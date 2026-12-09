"""Repeatable academic demonstration data; no real transactions or people."""
import json
from collections import Counter
from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

from .database import Base, engine, SessionLocal
from .models import (
    User, AdminProfile, Category, Product, ProductImage, Address, Order,
    OrderItem, Payment, Review, Coupon, InventoryTransaction, ScrapedProduct,
    PriceHistory, AuditLog, Setting,
)
from .security import hash_password, verify_password, PRODUCTION

CATEGORIES = ('Smartphones', 'Laptops', 'Electronics', 'Headphones', 'Fashion',
              'Footwear', 'Home appliances', 'Furniture', 'Books', 'Accessories',
              'Beauty and personal care', 'Sports and fitness')


def money(value):
    return float(Decimal(str(value)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))


def seed(db):
    existing = db.query(User).filter_by(role='admin').first()
    if existing:
        if PRODUCTION and verify_password('admin', existing.password_hash):
            raise RuntimeError('Change the default administrator password before production.')
        return
    if PRODUCTION:
        raise RuntimeError('Initialize locally in development and change the administrator password before production.')
    catalog = json.loads(Path(__file__).with_name('catalog.json').read_text(encoding='utf-8'))
    if len(catalog) != 60 or set(row['category'] for row in catalog) != set(CATEGORIES):
        raise RuntimeError('The demo catalog must contain 60 products across the 12 required categories.')
    current = datetime.now(timezone.utc).replace(tzinfo=None, microsecond=0)
    admin = User(id='ADM-000000000001', name='ShopIntel Admin',
                 email='admin@shopintel.test', mobile='9000000000', role='admin',
                 password_hash=hash_password('admin'), created_at=current-timedelta(days=200))
    db.add(admin)
    db.flush()
    db.add(AdminProfile(user_id=admin.id, username='admin'))
    categories = {}
    for index, name in enumerate(CATEGORIES, 1):
        rate = 5 if name == 'Books' else 12 if name in ('Fashion', 'Footwear') else 18
        item = Category(id=index, name=name, tax_rate=rate)
        db.add(item)
        categories[name] = item
    db.flush()
    products = []
    for index, row in enumerate(catalog, 1):
        category = categories[row['category']]
        values = {key: value for key, value in row.items()
                  if key in Product.__table__.columns.keys()
                  and key not in {'id', 'category_id', 'tax_rate', 'status', 'created_at', 'updated_at'}}
        item = Product(id=index, category_id=category.id, tax_rate=category.tax_rate,
                       status='active', created_at=current-timedelta(days=170-index), **values)
        db.add(item)
        products.append(item)
    db.flush()
    for product in products:
        for url in dict.fromkeys([product.image] + product.images):
            db.add(ProductImage(product_id=product.id, url=url, alt=product.name))
    names = ['Aarav Sharma', 'Ananya Rao', 'Vihaan Patel', 'Diya Menon', 'Arjun Reddy',
             'Ishaan Mehta', 'Saanvi Iyer', 'Kabir Shah', 'Aadhya Nair', 'Rohan Das',
             'Myra Kapoor', 'Sai Kumar', 'Kiara Bose', 'Aditya Joshi', 'Avni Singh',
             'Reyansh Jain', 'Tara Verma', 'Krishna Roy', 'Nisha Gupta', 'Vivaan Sethi']
    users = []
    # Fictional demo accounts share a known development-only password hash.
    customer_hash = hash_password('DemoShop123!')
    for index, name in enumerate(names):
        user = User(id=f'CUS-{index+1:012d}', name=name, role='customer',
                    email='demo@shopintel.test' if index == 0 else f'customer{index+1:02d}@shopintel.test',
                    mobile=f'900000{index+1:04d}', password_hash=customer_hash,
                    created_at=current-timedelta(days=190-index*3))
        db.add(user)
        users.append(user)
    db.flush()
    base_address = {'name': users[0].name, 'phone': users[0].mobile,
                    'email': users[0].email, 'house': '24', 'street': 'Demo Park Road',
                    'city': 'Bengaluru', 'state': 'Karnataka', 'pincode': '560001'}
    db.add(Address(user_id=users[0].id, **base_address))
    sold = Counter()
    movements = []
    eligible_reviews = []
    order_number = 0
    for customer_index, user in enumerate(users):
        for sequence in range(5):
            order_number += 1
            status = ('delivered' if sequence < 3 else 'pending' if sequence == 3
                      else ('confirmed', 'processing', 'shipped', 'cancelled')[customer_index % 4])
            created = current-timedelta(days=150-sequence*28-customer_index%16, hours=customer_index%12)
            selected = [products[(customer_index*3+sequence*7+line) % len(products)] for line in range(3)]
            quantities = [1, 1, 2 if order_number % 7 == 0 else 1]
            subtotal = money(sum(product.price*qty for product, qty in zip(selected, quantities)))
            discount = money(min(subtotal*.1, 1000)) if order_number % 4 == 0 else 0
            ratio = 1-discount/subtotal
            tax = money(sum(money(product.price*qty*ratio*product.tax_rate/100)
                            for product, qty in zip(selected, quantities)))
            delivery = 99 if subtotal-discount < 2500 else 0
            total = money(subtotal-discount+tax+delivery)
            method = ('upi', 'card', 'wallet', 'cod')[order_number % 4]
            payment_state = 'pending' if method == 'cod' and status != 'delivered' else 'successful'
            if status == 'cancelled':
                payment_state = 'failed' if method == 'cod' else 'refunded'
            order = Order(id=f'ORD-{order_number:012d}', user_id=user.id,
                          subtotal=subtotal, discount=discount, tax=tax, delivery=delivery,
                          total=total, payment_method=method, payment_status=payment_state,
                          status=status, created_at=created,
                          address={**base_address, 'name':user.name, 'phone':user.mobile, 'email':user.email})
            for product, quantity in zip(selected, quantities):
                order.items.append(OrderItem(product_id=product.id, name=product.name,
                                             category=CATEGORIES[product.category_id-1], price=product.price,
                                             quantity=quantity, tax_rate=product.tax_rate, image=product.image))
                movements.append(InventoryTransaction(product_id=product.id, quantity=-quantity,
                                                      reason=f'Sample purchase {order.id}', created_at=created))
                if status == 'cancelled':
                    movements.append(InventoryTransaction(product_id=product.id, quantity=quantity,
                                                          reason=f'Sample cancellation {order.id}', created_at=created+timedelta(hours=1)))
                else:
                    sold[product.id] += quantity
                if status == 'delivered':
                    eligible_reviews.append((product.id, user.id, created+timedelta(days=4)))
            db.add(order)
            db.flush()
            db.add(Payment(id=f'TXN-{order_number:012d}', order_id=order.id,
                           user_id=user.id, method=method, amount=total, status=payment_state,
                           refund_status='refunded' if payment_state == 'refunded' else 'not_required' if status == 'cancelled' else 'none',
                           created_at=created))
    for product in products:
        db.add(InventoryTransaction(product_id=product.id, quantity=product.stock+sold[product.id],
                                    reason='Opening sample inventory', created_at=current-timedelta(days=200)))
    db.add_all(movements)
    texts = [(5,'Excellent quality and reliable performance. Comfortable design and quick delivery.'),
             (4,'Good value and attractive design. Packaging was secure and quality matches the description.'),
             (5,'Great quality for everyday use. Comfortable design, easy setup and excellent performance.'),
             (3,'Good performance overall, but delivery was slow. Packaging could be better.'),
             (2,'Disappointed with the packaging and slow delivery. Quality could improve for this price.'),
             (4,'Useful features and good value. The design is stylish and performance feels reliable.')]
    seen = set()
    for product_id, user_id, created in eligible_reviews:
        pair = (product_id, user_id)
        if pair in seen:
            continue
        rating, text = texts[len(seen) % len(texts)]
        seen.add(pair)
        db.add(Review(product_id=product_id, user_id=user_id, rating=rating, text=text, created_at=created))
        if len(seen) == 150:
            break
    if len(seen) != 150:
        raise RuntimeError('Unable to seed 150 unique verified-purchase reviews.')
    for product in products[:18]:
        for source, factor in (('Demo Market A', .94), ('Demo Market B', 1.07)):
            price = money(product.price*factor)
            db.add(ScrapedProduct(product_id=product.id, name=product.name, brand=product.brand,
                                 model=product.sku, description=product.description, price=price,
                                 currency='INR', url=f'/products/{product.id}', source=source,
                                 is_demo=True, created_at=current-timedelta(hours=8)))
            db.add(PriceHistory(product_id=product.id, price=price, source=source, created_at=current-timedelta(hours=8)))
    db.add_all([Coupon(code='WELCOME10', discount_percent=10, min_order=500, max_discount=1000, active=True),
                Coupon(code='SMART15', discount_percent=15, min_order=10000, max_discount=2500, active=True)])
    db.add_all([Setting(key='store_name', value='ShopIntel'), Setting(key='delivery_charge', value=99),
                Setting(key='free_delivery_threshold', value=2500)])
    db.add(AuditLog(user_id=admin.id, action='seed', details='Academic sample data: 60 products, 20 fictional customers, 100 simulated orders/payments, 150 verified-purchase sample reviews.'))
    db.commit()


if __name__ == '__main__':
    Base.metadata.create_all(engine)
    with SessionLocal() as session:
        seed(session)
    print('ShopIntel demonstration data initialized. Existing records preserved.')
