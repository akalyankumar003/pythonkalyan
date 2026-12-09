import csv
import io
import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest


def checked(response):
    assert response.status_code < 300, response.text
    return response.json()


def checkout(client, customer, address, key=None, method='upi'):
    return client.post('/api/checkout', headers=customer['headers'], json={
        'address':address,'payment_method':method,'idempotency_key':key or uuid.uuid4().hex})


def test_seed_consistency(client):
    from app.database import SessionLocal
    from app.models import User, Product, Category, Order, OrderItem, Payment, Review
    from app.security import verify_password
    with SessionLocal() as db:
        assert db.query(Category).count() >= 12
        assert db.query(Product).count() >= 60
        assert db.query(User).filter_by(role='customer').count() >= 20
        assert db.query(Order).count() >= 100
        assert db.query(Payment).count() >= 100
        assert db.query(Review).count() >= 150
        admin=db.query(User).filter_by(role='admin').first()
        assert admin.password_hash != 'admin' and verify_password('admin', admin.password_hash)
        for order in db.query(Order):
            assert order.subtotal == pytest.approx(sum(i.price*i.quantity for i in order.items),abs=.01)
            assert order.total == pytest.approx(order.subtotal-order.discount+order.tax+order.delivery,abs=.01)
            assert db.query(Payment).filter_by(order_id=order.id).one().amount == order.total
        for review in db.query(Review):
            assert db.query(OrderItem).join(Order).filter(Order.user_id==review.user_id,OrderItem.product_id==review.product_id,Order.status=='delivered').first()


def test_roles_and_sensitive_fields(client, admin_headers, customer):
    assert checked(client.get('/api/auth/me',headers=admin_headers))['role']=='admin'
    for path in ['/api/analytics','/api/admin/customers','/api/admin/payments','/api/inventory','/api/reports/customers?format=json']:
        assert client.get(path).status_code == 401
        assert client.get(path,headers=customer['headers']).status_code == 403
    records=checked(client.get('/api/admin/customers',headers=admin_headers))
    assert all(not {'password','password_hash','token','secret'}.intersection(r) for r in records)
    assert client.get('/api/cart',headers=admin_headers).status_code == 403
    assert client.post('/api/auth/login',json={'username':customer['registration']['email'],'password':'TestShop123!','role':'admin'}).status_code in (401,403)


@pytest.mark.parametrize('field,value',[('email','invalid'),('mobile','123'),('password','weak'),('confirm_password','different'),('terms',False)])
def test_registration_validation(client,field,value):
    data={'name':'Test User','email':uuid.uuid4().hex+'@example.test','mobile':'9876543210','password':'TestShop123!','confirm_password':'TestShop123!','terms':True}
    data[field]=value
    assert client.post('/api/auth/register',json=data).status_code == 422


def test_customers_have_independent_data(client,customer_factory,product_factory,address):
    a,b=customer_factory(),customer_factory();p=product_factory()
    checked(client.post('/api/cart',headers=a['headers'],json={'product_id':p['id'],'quantity':1}))
    assert checked(client.get('/api/cart',headers=b['headers']))['items']==[]
    saved=checked(client.post('/api/addresses',headers=a['headers'],json=address))
    assert checked(client.get('/api/addresses',headers=b['headers']))==[]
    assert client.delete(f"/api/addresses/{saved['id']}",headers=b['headers']).status_code in (403,404)
    checked(client.post(f"/api/wishlist/{p['id']}",headers=a['headers']))
    assert checked(client.get('/api/wishlist',headers=b['headers']))==[]
    order=checked(checkout(client,a,address))
    assert client.get('/api/orders/'+order['id'],headers=b['headers']).status_code in (403,404)


def test_cart_tax_discount_checkout_idempotency_and_cancel(client,admin_headers,customer,product_factory,address):
    a=product_factory(price=1000,tax_rate=18);b=product_factory(price=500,tax_rate=5)
    h=customer['headers']
    checked(client.post('/api/cart',headers=h,json={'product_id':a['id'],'quantity':2}))
    checked(client.post('/api/cart',headers=h,json={'product_id':b['id'],'quantity':1}))
    cart=checked(client.post('/api/cart/coupon',headers=h,json={'code':'WELCOME10'}))
    assert cart['subtotal']==2500 and cart['discount']==250
    assert cart['tax']==pytest.approx(346.5)
    assert cart['total']==pytest.approx(cart['subtotal']-cart['discount']+cart['tax']+cart['delivery'])
    key=uuid.uuid4().hex
    order=checked(checkout(client,customer,address,key))
    again=checked(checkout(client,customer,address,key))
    assert again['id']==order['id']
    assert checked(client.get(f"/api/products/{a['id']}"))['stock']==18
    checked(client.post(f"/api/orders/{order['id']}/cancel",headers=h))
    checked(client.post(f"/api/orders/{order['id']}/cancel",headers=h))
    assert checked(client.get(f"/api/products/{a['id']}"))['stock']==20
    assert checked(client.get(f"/api/orders/{order['id']}",headers=h))['payment_status']=='refunded'


def test_negative_quantity_and_stock_revalidation(client,customer_factory,product_factory,address):
    a,b=customer_factory(),customer_factory();p=product_factory(stock=1)
    assert client.post('/api/cart',headers=a['headers'],json={'product_id':p['id'],'quantity':-1}).status_code==422
    for u in (a,b):checked(client.post('/api/cart',headers=u['headers'],json={'product_id':p['id'],'quantity':1}))
    checked(checkout(client,a,address))
    assert checkout(client,b,address).status_code in (409,422)
    assert checked(client.get(f"/api/products/{p['id']}"))['stock']==0


def test_concurrent_last_unit_only_sells_once(client,customer_factory,product_factory,address):
    customers=[customer_factory(),customer_factory()];p=product_factory(stock=1)
    for c in customers:checked(client.post('/api/cart',headers=c['headers'],json={'product_id':p['id'],'quantity':1}))
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses=list(pool.map(lambda c:checkout(client,c,address),customers))
    assert sum(r.status_code in (200,201) for r in responses)==1
    assert all(r.status_code in (200,201,409,422) for r in responses)
    assert checked(client.get(f"/api/products/{p['id']}"))['stock']==0


def test_failed_multi_item_checkout_rolls_back_stock(client,admin_headers,customer,product_factory,address):
    a,b=product_factory(stock=5),product_factory(stock=1);h=customer['headers']
    for p in (a,b):checked(client.post('/api/cart',headers=h,json={'product_id':p['id'],'quantity':1}))
    checked(client.put(f"/api/products/{b['id']}",headers=admin_headers,json={'stock':0}))
    assert checkout(client,customer,address).status_code in (409,422)
    assert checked(client.get(f"/api/products/{a['id']}"))['stock']==5


def test_archive_preserves_order_snapshot(client,admin_headers,customer,product_factory,address):
    p=product_factory();checked(client.post('/api/cart',headers=customer['headers'],json={'product_id':p['id'],'quantity':1}))
    order=checked(checkout(client,customer,address))
    checked(client.put(f"/api/products/{p['id']}",headers=admin_headers,json={'name':'Changed catalog name','price':1200}))
    checked(client.delete(f"/api/products/{p['id']}",headers=admin_headers))
    assert client.get(f"/api/products/{p['id']}").status_code==404
    snapshot=checked(client.get('/api/orders/'+order['id'],headers=customer['headers']))['items'][0]
    assert snapshot['name']==p['name'] and snapshot['price']==p['price']


def test_fifo_queue(client,admin_headers):
    from app.database import SessionLocal
    from app.models import Order
    with SessionLocal() as db:
        expected=db.query(Order).filter_by(status='pending').order_by(Order.created_at,Order.id).first().id
    order=checked(client.post('/api/orders/process-next',headers=admin_headers))
    assert order['id']==expected and order['status']=='confirmed'


def test_verified_reviews_update_keywords(client,admin_headers,customer,product_factory,address):
    p=product_factory();h=customer['headers'];review={'rating':5,'text':'Battery quality, battery performance and comfortable design.'}
    assert client.post(f"/api/products/{p['id']}/reviews",headers=h,json=review).status_code==403
    checked(client.post('/api/cart',headers=h,json={'product_id':p['id'],'quantity':1}))
    order=checked(checkout(client,customer,address))
    for status in ['confirmed','processing','shipped','delivered']:
        checked(client.put('/api/orders/'+order['id']+'/status',headers=admin_headers,json={'status':status}))
    checked(client.post(f"/api/products/{p['id']}/reviews",headers=h,json=review))
    result=checked(client.get('/api/reviews/intelligence',headers=admin_headers))
    assert result['total']>=151
    assert any(k['word']=='battery' and k['count']>=2 for k in result['keywords'])
    assert client.post(f"/api/products/{p['id']}/reviews",headers=h,json=review).status_code in (409,422)


def test_analytics_uses_database_and_reports_valid(client,admin_headers):
    from app.database import SessionLocal
    from app.models import Order
    with SessionLocal() as db:
        expected=sum(o.total for o in db.query(Order) if o.status not in ('cancelled','refunded') and o.payment_status!='refunded')
    assert checked(client.get('/api/analytics',headers=admin_headers))['kpis']['revenue']==pytest.approx(expected,abs=.01)
    for kind in ['daily','monthly','products','categories','customers','inventory','low-stock','payments','comparisons','reviews']:
        response=client.get(f'/api/reports/{kind}?format=json',headers=admin_headers)
        assert response.status_code==200,response.text
        assert isinstance(response.json(),(list,dict))
        response=client.get(f'/api/reports/{kind}?format=csv',headers=admin_headers)
        assert response.status_code==200,response.text
        assert next(csv.reader(io.StringIO(response.text)))


def test_demo_extraction_saves_labelled_records(client,admin_headers,product_factory):
    p=product_factory()
    result=checked(client.post('/api/scrape',headers=admin_headers,json={'source':'demo','product_id':p['id']}))
    assert len(result['records'])>=2 and all(r['is_demo'] for r in result['records'])
    assert client.post('/api/scrape',headers=admin_headers,json={'source':'live','product_id':p['id'],'url':'http://127.0.0.1/internal'}).status_code==422
