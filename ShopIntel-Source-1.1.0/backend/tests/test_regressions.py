import uuid
import pytest


def test_password_whitespace_preserved(client):
    password='  StrongPassword123!  ';email=uuid.uuid4().hex+'@example.test'
    data={'name':'Password Test','email':email,'mobile':'9876543210','password':password,'confirm_password':password,'terms':True}
    assert client.post('/api/auth/register',json=data).status_code in (200,201)
    assert client.post('/api/auth/login',json={'username':email,'password':password,'role':'customer'}).status_code==200
    assert client.post('/api/auth/login',json={'username':email,'password':password.strip(),'role':'customer'}).status_code==401


def test_coupon_can_be_removed(client,customer,product_factory):
    p=product_factory();h=customer['headers']
    client.post('/api/cart',headers=h,json={'product_id':p['id'],'quantity':1})
    assert client.post('/api/cart/coupon',headers=h,json={'code':'WELCOME10'}).json()['discount']==100
    response=client.post('/api/cart/coupon',headers=h,json={'code':''})
    assert response.status_code==200
    assert response.json()['discount']==0 and response.json()['tax']==180


def test_malformed_nested_address_and_image_url_are_validation_errors(client,customer,product_factory,admin_headers):
    r=client.post('/api/checkout',headers=customer['headers'],json={'address':[],'payment_method':'cod','idempotency_key':uuid.uuid4().hex})
    assert r.status_code==422
    p=product_factory()
    assert client.put(f"/api/products/{p['id']}",headers=admin_headers,json={'image':'https://cdn.dummyjson.com:bad/image.png'}).status_code==422


def test_refund_excluded_from_revenue_and_retained_on_cancel(client,customer,product_factory,admin_headers,address):
    p=product_factory();h=customer['headers']
    baseline=client.get('/api/analytics',headers=admin_headers).json()['kpis']['revenue']
    client.post('/api/cart',headers=h,json={'product_id':p['id'],'quantity':1})
    order=client.post('/api/checkout',headers=h,json={'address':address,'payment_method':'upi','idempotency_key':uuid.uuid4().hex}).json()
    assert client.get('/api/analytics',headers=admin_headers).json()['kpis']['revenue']==pytest.approx(baseline+order['total'],abs=.01)
    assert client.put('/api/admin/payments/'+order['transaction_id'],headers=admin_headers,json={'status':'refunded'}).status_code==200
    assert client.get('/api/analytics',headers=admin_headers).json()['kpis']['revenue']==pytest.approx(baseline,abs=.01)
    response=client.post('/api/orders/'+order['id']+'/cancel',headers=h)
    assert response.status_code==200 and response.json()['payment_status']=='refunded'


def test_login_rate_limiter(client):
    for _ in range(20):
        assert client.post('/api/auth/login',json={'username':'absent@example.test','password':'incorrect','role':'customer'}).status_code==401
    assert client.post('/api/auth/login',json={'username':'absent@example.test','password':'incorrect','role':'customer'}).status_code==429
