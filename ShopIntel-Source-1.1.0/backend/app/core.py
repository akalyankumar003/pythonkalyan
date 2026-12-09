"""Commerce workflows. All payments are simulations; INR catalog prices exclude tax."""
import csv
import io
import json
import math
import os
import re
import secrets
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from urllib.parse import urlparse
from PIL import Image, UnidentifiedImageError
from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile, File
from fastapi.responses import Response
from sqlalchemy import func, or_, update
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from .database import get_db, ROOT
from .models import *
from .security import *

router = APIRouter()
UPLOAD_DIR = Path(os.getenv('UPLOAD_DIR', str(ROOT / 'uploads')))
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
STATUSES = ('pending', 'confirmed', 'processing', 'shipped', 'delivered')
PAYMENT_METHODS = ('cod', 'upi', 'card', 'wallet')

def identifier(prefix):
    return f'{prefix}-{secrets.token_hex(6).upper()}'

def rounded(value):
    return float(Decimal(str(value)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))

def record(obj, exclude=()):
    return {c.name: (getattr(obj, c.name).isoformat() if isinstance(getattr(obj, c.name), datetime) else getattr(obj, c.name)) for c in obj.__table__.columns if c.name not in exclude}

def user_data(user):
    return record(user, ('password_hash', 'cart_coupon', 'recent'))

def audit(db, user, action, details):
    db.add(AuditLog(user_id=user.id if user else None, action=action, details=str(details)[:2000]))

def find(db, model, key):
    item = db.get(model, key)
    if not item:
        raise HTTPException(404, 'Record not found.')
    return item

def text_field(data, key, maximum=200, required=True):
    if not isinstance(data, dict):
        raise HTTPException(422, 'Provide fields as a JSON object.')
    value = data.get(key, '')
    if not isinstance(value, str):
        raise HTTPException(422, f'{key} must be text.')
    value = value.strip()
    if (required and not value) or len(value) > maximum:
        raise HTTPException(422, f'{key.replace("_", " ").title()} is required and must be at most {maximum} characters.')
    return value

def number(data, key, default=None, minimum=0, maximum=100000000, integer=False):
    value = data.get(key, default)
    try:
        if isinstance(value, bool):
            raise ValueError()
        parsed = float(value)
        if not math.isfinite(parsed) or parsed < minimum or parsed > maximum or (integer and parsed != int(parsed)):
            raise ValueError()
        return int(parsed) if integer else rounded(parsed)
    except (TypeError, ValueError, OverflowError):
        raise HTTPException(422, f'{key.replace("_", " ").title()} must be {"an integer" if integer else "a number"} between {minimum} and {maximum}.')

def validate_contact(email, mobile):
    if len(email) > 254 or not EMAIL_RE.fullmatch(email):
        raise HTTPException(422, 'Enter a valid email address.')
    if not MOBILE_RE.fullmatch(mobile):
        raise HTTPException(422, 'Enter a 10-digit Indian mobile number starting with 6–9.')

def validate_image(url):
    if not isinstance(url, str) or len(url) > 2048:
        raise HTTPException(422, 'Enter a valid image URL.')
    if re.fullmatch(r'/(?:products|uploads)/[A-Za-z0-9_.-]+\.(?:webp|png|jpe?g)', url):
        return url
    try:
        parsed = urlparse(url)
        port = parsed.port
    except ValueError:
        raise HTTPException(422, 'Enter a valid image URL.')
    approved = {'cdn.dummyjson.com', 'i.dummyjson.com', 'images.unsplash.com', 'fakestoreapi.com', 'images.pexels.com', 'upload.wikimedia.org'}
    if parsed.scheme != 'https' or parsed.hostname not in approved or parsed.username or parsed.password or port not in (None, 443):
        raise HTTPException(422, 'Use an uploaded photo or an approved HTTPS catalog image from DummyJSON, Unsplash, Pexels, Wikimedia or Fake Store.')
    return url

def product_data(db, product):
    data = record(product)
    data['category'] = product.category_rel.name
    rating, count = db.query(func.avg(Review.rating), func.count(Review.id)).filter_by(product_id=product.id).one()
    data.update(rating=round(rating or 0, 1), review_count=count, discount=round((1-product.price/product.original_price)*100) if product.original_price else 0)
    return data

def order_data(db, order):
    data = record(order, ('idempotency_key',))
    data['items'] = [record(item) for item in order.items]
    customer = db.get(User, order.user_id)
    payment = db.query(Payment).filter_by(order_id=order.id).first()
    data.update(customer_name=customer.name if customer else 'Customer', transaction_id=payment.id if payment else None, simulated=True)
    return data

def settings_data(db):
    values = {'delivery_charge': 99, 'free_delivery_threshold': 2500, 'store_name': 'ShopIntel'}
    values.update({s.key:s.value for s in db.query(Setting).all()})
    return values

@router.post('/auth/login')
def login(data: dict, request: Request, db: Session = Depends(get_db)):
    limit_login(request)
    role = data.get('role', 'customer')
    username = text_field(data, 'username', 254).lower()
    password = data.get('password')
    if not isinstance(password, str) or not 1 <= len(password) <= 128:
        raise HTTPException(422, 'Enter a valid password.')
    if role not in ('admin', 'customer'):
        raise HTTPException(422, 'Choose a valid sign-in portal.')
    email = 'admin@shopintel.test' if role == 'admin' and username == 'admin' else username
    user = db.query(User).filter_by(email=email, role=role).first()
    if not user or not verify_password(password, user.password_hash):
        raise HTTPException(401, 'The username or password is incorrect.')
    if user.status != 'active':
        raise HTTPException(403, 'This account is inactive.')
    audit(db, user, 'login', f'{role} portal login')
    db.commit()
    return {'token': token_for(user), 'user': user_data(user)}

@router.post('/auth/register', status_code=201)
def register(data: dict, request: Request, db: Session = Depends(get_db)):
    limit_login(request)
    name, email, mobile = text_field(data, 'name', 100), text_field(data, 'email', 254).lower(), text_field(data, 'mobile', 10)
    password = data.get('password')
    validate_contact(email, mobile)
    validate_password(password)
    if password != data.get('confirm_password'):
        raise HTTPException(422, 'The passwords do not match.')
    if data.get('terms') is not True:
        raise HTTPException(422, 'Accept the demonstration terms to register.')
    if db.query(User).filter_by(email=email).first():
        raise HTTPException(409, 'An account with this email already exists.')
    user = User(id=identifier('CUS'), name=name, email=email, mobile=mobile, password_hash=hash_password(password), role='customer')
    db.add(user)
    db.flush()
    audit(db, user, 'register', 'Customer account created')
    db.commit()
    return {'token': token_for(user), 'user': user_data(user)}

@router.get('/auth/me')
@router.get('/profile')
def profile(user: User = Depends(get_user)):
    return user_data(user)

@router.put('/profile')
def update_profile(data: dict, user: User = Depends(get_user), db: Session = Depends(get_db)):
    user.name = text_field(data, 'name', 100)
    mobile = text_field(data, 'mobile', 10)
    validate_contact(user.email, mobile)
    user.mobile = mobile
    db.commit()
    return user_data(user)

@router.post('/auth/password')
def change_password(data: dict, user: User = Depends(get_user), db: Session = Depends(get_db)):
    if not verify_password(data.get('old_password'), user.password_hash):
        raise HTTPException(422, 'Current password is incorrect.')
    password = data.get('new_password')
    validate_password(password)
    user.password_hash = hash_password(password)
    user.password_changed = True
    audit(db, user, 'password_change', 'Password updated')
    db.commit()
    return {'message': 'Password updated.'}

@router.get('/categories')
def categories(db: Session = Depends(get_db)):
    return [record(c) for c in db.query(Category).order_by(Category.id)]

@router.post('/categories', status_code=201)
def create_category(data: dict, admin: User = Depends(get_admin), db: Session = Depends(get_db)):
    name = text_field(data, 'name', 100)
    if db.query(Category).filter(func.lower(Category.name) == name.lower()).first():
        raise HTTPException(409, 'Category already exists.')
    category = Category(name=name, tax_rate=number(data, 'tax_rate', 18, maximum=100))
    db.add(category)
    audit(db, admin, 'create_category', name)
    db.commit()
    return record(category)

@router.put('/categories/{category_id}')
def edit_category(category_id: int, data: dict, admin: User = Depends(get_admin), db: Session = Depends(get_db)):
    category = find(db, Category, category_id)
    if 'name' in data:
        name = text_field(data, 'name', 100)
        if db.query(Category).filter(func.lower(Category.name) == name.lower(), Category.id != category_id).first():
            raise HTTPException(409, 'Category already exists.')
        category.name = name
    if 'tax_rate' in data:
        category.tax_rate = number(data, 'tax_rate', maximum=100)
        db.query(Product).filter_by(category_id=category_id).update({'tax_rate':category.tax_rate})
    audit(db, admin, 'update_category', category.name)
    db.commit()
    return record(category)

@router.get('/products')
def products(search: str='', category: str='', brand: str='', min_price: float=0, max_price: float=100000000, rating: float=0, sort: str='featured', page: int=1, limit: int=12, include_archived: bool=False, credentials: HTTPAuthorizationCredentials=Depends(bearer), db: Session=Depends(get_db)):
    if page < 1 or not 1 <= limit <= 500 or not all(math.isfinite(v) for v in (min_price,max_price,rating)) or min_price < 0 or max_price < min_price or not 0 <= rating <= 5:
        raise HTTPException(422, 'Choose valid page, price and rating filters.')
    query = db.query(Product)
    if include_archived:
        get_admin(get_user(credentials, db))
    else:
        query = query.filter_by(status='active')
    if search:
        query = query.filter(or_(Product.name.ilike(f'%{search[:100]}%'), Product.sku.ilike(f'%{search[:100]}%'), Product.brand.ilike(f'%{search[:100]}%')))
    if category:
        query = query.join(Category).filter(Category.id == int(category) if category.isdigit() else Category.name == category)
    if brand:
        query = query.filter(Product.brand == brand)
    items = [product_data(db,p) for p in query.filter(Product.price >= min_price, Product.price <= max_price)]
    items = [p for p in items if p['rating'] >= rating]
    keys = {'featured':lambda p:p['id'], 'newest':lambda p:-p['id'], 'price_asc':lambda p:p['price'], 'price_desc':lambda p:-p['price'], 'rating':lambda p:-p['rating']}
    items.sort(key=keys.get(sort,keys['featured']))
    return {'items':items[(page-1)*limit:page*limit], 'total':len(items), 'pages':max(1, math.ceil(len(items)/limit))}

def product_values(db, data, current=None):
    base = record(current) if current else {}
    base.update(data)
    category = find(db, Category, number(base, 'category_id', integer=True, minimum=1))
    sku = text_field(base, 'sku', 40).upper()
    if not SKU_RE.fullmatch(sku):
        raise HTTPException(422, 'SKU must contain 3–40 letters, digits, underscores or hyphens.')
    other = db.query(Product).filter_by(sku=sku).first()
    if other and (not current or other.id != current.id):
        raise HTTPException(409, 'This SKU already exists.')
    price = number(base, 'price', minimum=0.01)
    original = number(base, 'original_price', price, minimum=price)
    specs = base.get('specifications', {})
    images = base.get('images', [])
    if not isinstance(specs, dict) or len(json.dumps(specs)) > 10000:
        raise HTTPException(422, 'Specifications must be an object under 10,000 characters.')
    if not isinstance(images, list) or len(images) > 10:
        raise HTTPException(422, 'Provide up to ten additional image URLs.')
    if base.get('status', 'active') not in ('active', 'archived'):
        raise HTTPException(422, 'Status must be active or archived.')
    return dict(sku=sku, name=text_field(base,'name',180), brand=text_field(base,'brand',100), category_id=category.id, description=text_field(base,'description',5000,False), specifications=specs, original_price=original, price=price, tax_rate=number(base,'tax_rate',category.tax_rate,maximum=100), stock=number(base,'stock',0,integer=True), min_stock=number(base,'min_stock',5,integer=True), supplier=text_field(base,'supplier',100,False), image=validate_image(base.get('image','')), images=[validate_image(i) for i in images], status=base.get('status','active'))

@router.get('/products/export')
def export_products(admin: User=Depends(get_admin), db: Session=Depends(get_db)):
    output = io.StringIO()
    fields = ['sku','name','brand','category_id','description','original_price','price','tax_rate','stock','min_stock','supplier','image','status']
    writer = csv.DictWriter(output, fieldnames=fields)
    writer.writeheader()
    for p in db.query(Product):
        row = {k:getattr(p,k) for k in fields}
        writer.writerow({k:"'"+v if isinstance(v,str) and v.startswith(('=','+','-','@','\t','\r')) else v for k,v in row.items()})
    return Response(output.getvalue(), media_type='text/csv', headers={'Content-Disposition':'attachment; filename="shopintel-products.csv"'})

@router.post('/products/import')
async def import_products(file: UploadFile=File(...), admin: User=Depends(get_admin), db: Session=Depends(get_db)):
    content = await file.read(2*1024*1024+1)
    if len(content)>2*1024*1024:
        raise HTTPException(422, 'CSV must be smaller than 2 MB.')
    try:
        rows = list(csv.DictReader(io.StringIO(content.decode('utf-8-sig'))))
    except (UnicodeDecodeError,csv.Error):
        raise HTTPException(422, 'Upload a valid UTF-8 CSV.')
    if not 1 <= len(rows) <= 500:
        raise HTTPException(422, 'Import 1–500 products at once.')
    for index,row in enumerate(rows,2):
        try:
            p = Product(**product_values(db,row))
            db.add(p)
            db.flush()
            db.add(InventoryTransaction(product_id=p.id,quantity=p.stock,reason='CSV initial stock'))
            db.add(ProductImage(product_id=p.id,url=p.image,alt=p.name))
        except HTTPException as e:
            raise HTTPException(e.status_code,f'Row {index}: {e.detail}')
    audit(db,admin,'import_products',f'{len(rows)} products')
    db.commit()
    return {'imported':len(rows)}

@router.post('/uploads')
async def upload_image(file: UploadFile=File(...), admin: User=Depends(get_admin)):
    content = await file.read(5*1024*1024+1)
    if len(content)>5*1024*1024:
        raise HTTPException(422,'Image must be smaller than 5 MB.')
    try:
        image = Image.open(io.BytesIO(content))
        if image.format not in ('PNG','JPEG','WEBP') or image.width*image.height>20000000:
            raise ValueError()
        image.load()
        image.thumbnail((1600,1600))
        filename = secrets.token_hex(16)+'.webp'
        image.convert('RGBA' if 'A' in image.getbands() else 'RGB').save(UPLOAD_DIR/filename,'WEBP',quality=88)
    except (UnidentifiedImageError,OSError,ValueError,Image.DecompressionBombError):
        raise HTTPException(422,'Upload a valid JPEG, PNG or WebP photograph under 20 megapixels.')
    return {'url':f'/uploads/{filename}'}

@router.post('/products', status_code=201)
def create_product(data: dict, admin: User=Depends(get_admin), db: Session=Depends(get_db)):
    p = Product(**product_values(db,data))
    db.add(p)
    db.flush()
    db.add(InventoryTransaction(product_id=p.id,quantity=p.stock,reason='Initial stock'))
    for url in dict.fromkeys([p.image]+p.images):
        db.add(ProductImage(product_id=p.id,url=url,alt=p.name))
    audit(db,admin,'create_product',p.sku)
    db.commit()
    return product_data(db,p)

@router.get('/products/{product_id}')
def product_detail(product_id: int, db: Session=Depends(get_db)):
    p = find(db,Product,product_id)
    if p.status!='active':
        raise HTTPException(404,'Product is no longer available.')
    data = product_data(db,p)
    data['reviews'] = [{**record(r,('user_id',)), 'name':db.get(User,r.user_id).name} for r in db.query(Review).filter_by(product_id=p.id).order_by(Review.created_at.desc())]
    data['similar'] = [product_data(db,item) for item in db.query(Product).filter(Product.category_id==p.category_id,Product.id!=p.id,Product.status=='active').limit(4)]
    data['comparisons'] = [record(item) for item in db.query(ScrapedProduct).filter_by(product_id=p.id).order_by(ScrapedProduct.created_at.desc()).limit(12)]
    return data

@router.put('/products/{product_id}')
def edit_product(product_id: int, data: dict, admin: User=Depends(get_admin), db: Session=Depends(get_db)):
    p = find(db,Product,product_id)
    values = product_values(db,data,p)
    if 'updated_at' in data and data['updated_at'] != p.updated_at.isoformat():
        raise HTTPException(409,'Product changed since it was opened. Refresh and retry.')
    delta = values['stock']-p.stock
    previous_stock = p.stock
    result = db.execute(update(Product).where(Product.id==p.id,Product.stock==previous_stock).values(**values))
    if result.rowcount!=1:
        raise HTTPException(409,'Stock changed. Refresh and retry.')
    if delta:
        db.add(InventoryTransaction(product_id=p.id,quantity=delta,reason='Administrator stock edit'))
    db.query(ProductImage).filter_by(product_id=p.id).delete()
    for url in dict.fromkeys([values['image']]+values['images']):
        db.add(ProductImage(product_id=p.id,url=url,alt=values['name']))
    audit(db,admin,'update_product',p.sku)
    db.commit()
    db.refresh(p)
    return product_data(db,p)

@router.delete('/products/{product_id}')
def archive_product(product_id: int, admin: User=Depends(get_admin), db: Session=Depends(get_db)):
    p = find(db,Product,product_id)
    p.status='archived'
    audit(db,admin,'archive_product',p.sku)
    db.commit()
    return {'message':'Product archived. Historical orders are preserved.'}


def cart_data(db, user):
    quantities = {item.product_id:item.quantity for item in db.query(CartItem).filter_by(user_id=user.id)}
    lookup = {p.id:p for p in db.query(Product).filter(Product.id.in_(quantities))} if quantities else {}
    items = [{'product':product_data(db,lookup[pid]),'quantity':qty} for pid,qty in quantities.items() if pid in lookup]
    subtotal = rounded(sum(i['product']['price']*i['quantity'] for i in items))
    coupon = db.query(Coupon).filter_by(code=user.cart_coupon,active=True).first() if user.cart_coupon else None
    discount = rounded(min(subtotal*coupon.discount_percent/100,coupon.max_discount)) if coupon and subtotal>=coupon.min_order else 0
    ratio = 1-discount/subtotal if subtotal else 1
    tax = rounded(sum(rounded(i['product']['price']*i['quantity']*ratio*i['product']['tax_rate']/100) for i in items))
    settings = settings_data(db)
    delivery = float(settings['delivery_charge']) if items and subtotal-discount<float(settings['free_delivery_threshold']) else 0
    return {'items':items,'subtotal':subtotal,'discount':discount,'tax':tax,'delivery':delivery,'total':rounded(subtotal-discount+tax+delivery),'coupon':coupon.code if coupon and discount else None,'prices_include_tax':False}

@router.get('/cart')
def get_cart(user:User=Depends(get_customer),db:Session=Depends(get_db)):
    return cart_data(db,user)

@router.post('/cart')
def add_cart(data:dict,user:User=Depends(get_customer),db:Session=Depends(get_db)):
    pid=number(data,'product_id',integer=True,minimum=1)
    qty=number(data,'quantity',1,integer=True,minimum=1,maximum=99)
    product=find(db,Product,pid)
    item=db.get(CartItem,(user.id,pid))
    qty+=item.quantity if item else 0
    if product.status!='active' or qty>product.stock or qty>99:
        raise HTTPException(409,'The requested quantity is not available.')
    if item:item.quantity=qty
    else:db.add(CartItem(user_id=user.id,product_id=pid,quantity=qty))
    db.commit()
    return cart_data(db,user)

@router.put('/cart/{product_id}')
def update_cart(product_id:int,data:dict,user:User=Depends(get_customer),db:Session=Depends(get_db)):
    item=find(db,CartItem,(user.id,product_id))
    qty=number(data,'quantity',integer=True,minimum=1,maximum=99)
    product=find(db,Product,product_id)
    if product.status!='active' or qty>product.stock:raise HTTPException(409,'The requested quantity is not available.')
    item.quantity=qty
    db.commit()
    return cart_data(db,user)

@router.delete('/cart/{product_id}')
def remove_cart(product_id:int,user:User=Depends(get_customer),db:Session=Depends(get_db)):
    db.query(CartItem).filter_by(user_id=user.id,product_id=product_id).delete()
    db.commit()
    return cart_data(db,user)

@router.post('/cart/coupon')
def apply_coupon(data:dict,user:User=Depends(get_customer),db:Session=Depends(get_db)):
    code=text_field(data,'code',30,False).upper()
    if not code:
        user.cart_coupon=None
        db.commit()
        return cart_data(db,user)
    coupon=db.query(Coupon).filter_by(code=code,active=True).first()
    if not coupon:raise HTTPException(422,'This coupon is invalid or inactive.')
    if cart_data(db,user)['subtotal']<coupon.min_order:raise HTTPException(422,f'This coupon requires a subtotal of ₹{coupon.min_order:,.2f}.')
    user.cart_coupon=code
    db.commit()
    return cart_data(db,user)

@router.get('/wishlist')
def wishlist(user:User=Depends(get_customer),db:Session=Depends(get_db)):
    ids=[w.product_id for w in db.query(Wishlist).filter_by(user_id=user.id)]
    return [product_data(db,p) for p in db.query(Product).filter(Product.id.in_(ids),Product.status=='active')]

@router.post('/wishlist/{product_id}')
def toggle_wishlist(product_id:int,user:User=Depends(get_customer),db:Session=Depends(get_db)):
    product=find(db,Product,product_id)
    item=db.get(Wishlist,(user.id,product_id))
    if item:db.delete(item)
    else:
        if product.status!='active':raise HTTPException(404,'This product is no longer available.')
        db.add(Wishlist(user_id=user.id,product_id=product_id))
    db.commit()
    return {'saved':not bool(item)}

@router.get('/recent')
def recent(user:User=Depends(get_customer),db:Session=Depends(get_db)):
    ids=list(reversed(user.recent or []))
    lookup={p.id:p for p in db.query(Product).filter(Product.id.in_(ids),Product.status=='active')}
    return [product_data(db,lookup[pid]) for pid in ids if pid in lookup]

@router.post('/recent/{product_id}')
def push_recent(product_id:int,user:User=Depends(get_customer),db:Session=Depends(get_db)):
    find(db,Product,product_id)
    stack=[pid for pid in (user.recent or []) if pid!=product_id]
    stack.append(product_id)
    user.recent=stack[-12:]
    db.commit()
    return {'message':'Recently viewed list updated.'}

def address_values(data):
    fields=('name','phone','email','house','street','city','state','pincode')
    values={key:text_field(data,key,254 if key=='email' else 150) for key in fields}
    validate_contact(values['email'],values['phone'])
    if not PIN_RE.fullmatch(values['pincode']):raise HTTPException(422,'PIN code must contain six digits and cannot start with zero.')
    return values

@router.get('/addresses')
def addresses(user:User=Depends(get_customer),db:Session=Depends(get_db)):
    return [record(a) for a in db.query(Address).filter_by(user_id=user.id)]

@router.post('/addresses',status_code=201)
def create_address(data:dict,user:User=Depends(get_customer),db:Session=Depends(get_db)):
    address=Address(user_id=user.id,**address_values(data))
    db.add(address)
    db.commit()
    return record(address)

@router.delete('/addresses/{address_id}')
def delete_address(address_id:int,user:User=Depends(get_customer),db:Session=Depends(get_db)):
    address=find(db,Address,address_id)
    if address.user_id!=user.id:raise HTTPException(404,'Address not found.')
    db.delete(address)
    db.commit()
    return {'message':'Address deleted.'}

@router.post('/checkout',status_code=201)
def checkout(data:dict,user:User=Depends(get_customer),db:Session=Depends(get_db)):
    key=text_field(data,'idempotency_key',100)
    if not re.fullmatch(r'[A-Za-z0-9_-]{8,100}',key):raise HTTPException(422,'Provide a valid unique checkout request key.')
    existing=db.query(Order).filter_by(user_id=user.id,idempotency_key=key).first()
    if existing:return order_data(db,existing)
    address=address_values(data.get('address',{}))
    method=data.get('payment_method')
    if method not in PAYMENT_METHODS:raise HTTPException(422,'Choose a supported simulated payment method.')
    cart=cart_data(db,user)
    if not cart['items']:raise HTTPException(422,'Your cart is empty.')
    order=Order(id=identifier('ORD'),user_id=user.id,idempotency_key=key,address=address,payment_method=method,payment_status='pending' if method=='cod' else 'successful',status='pending',**{k:cart[k] for k in ('subtotal','discount','tax','delivery','total')})
    try:
        for item in cart['items']:
            p,qty=item['product'],item['quantity']
            result=db.execute(update(Product).where(Product.id==p['id'],Product.stock>=qty,Product.status=='active').values(stock=Product.stock-qty))
            if result.rowcount!=1:raise HTTPException(409,f'{p["name"]} no longer has enough stock. Update your cart.')
            order.items.append(OrderItem(product_id=p['id'],name=p['name'],category=p['category'],price=p['price'],quantity=qty,tax_rate=p['tax_rate'],image=p['image']))
            db.add(InventoryTransaction(product_id=p['id'],quantity=-qty,reason=f'Purchase {order.id}'))
        db.add(order)
        db.flush()
        db.add(Payment(id=identifier('TXN'),order_id=order.id,user_id=user.id,method=method,amount=order.total,status=order.payment_status))
        db.query(CartItem).filter_by(user_id=user.id).delete()
        user.cart_coupon=None
        audit(db,user,'checkout',f'{order.id}; simulated payment')
        db.commit()
    except IntegrityError:
        db.rollback()
        existing=db.query(Order).filter_by(user_id=user.id,idempotency_key=key).first()
        if existing:return order_data(db,existing)
        raise HTTPException(409,'Checkout conflicted with another request. Please retry.')
    return order_data(db,order)

@router.get('/orders')
def orders(user:User=Depends(get_user),db:Session=Depends(get_db)):
    query=db.query(Order)
    if user.role!='admin':query=query.filter_by(user_id=user.id)
    return [order_data(db,o) for o in query.order_by(Order.created_at.desc())]

@router.post('/orders/process-next')
def process_next(admin:User=Depends(get_admin),db:Session=Depends(get_db)):
    order=db.query(Order).filter_by(status='pending').order_by(Order.created_at,Order.id).first()
    if not order:raise HTTPException(404,'There are no pending orders to process.')
    result=db.execute(update(Order).where(Order.id==order.id,Order.status=='pending').values(status='confirmed'))
    if result.rowcount!=1:raise HTTPException(409,'Another operator processed this order. Retry.')
    audit(db,admin,'process_next_order',order.id)
    db.commit()
    db.refresh(order)
    return order_data(db,order)

@router.get('/orders/{order_id}')
def get_order(order_id:str,user:User=Depends(get_user),db:Session=Depends(get_db)):
    if not ORDER_ID_RE.fullmatch(order_id):raise HTTPException(422,'Invalid order ID.')
    order=find(db,Order,order_id)
    if user.role!='admin' and order.user_id!=user.id:raise HTTPException(404,'Order not found.')
    return order_data(db,order)

def cancel_order(db,order,user):
    if order.status=='cancelled':return
    if order.status not in ('pending','confirmed','processing'):raise HTTPException(409,'Only orders that have not shipped can be cancelled.')
    result=db.execute(update(Order).where(Order.id==order.id,Order.status==order.status).values(status='cancelled'))
    if result.rowcount!=1:raise HTTPException(409,'This order changed. Refresh and retry.')
    for item in order.items:
        db.execute(update(Product).where(Product.id==item.product_id).values(stock=Product.stock+item.quantity))
        db.add(InventoryTransaction(product_id=item.product_id,quantity=item.quantity,reason=f'Cancellation {order.id}'))
    payment=db.query(Payment).filter_by(order_id=order.id).first()
    if payment.status in ('successful','refunded'):
        payment.status=order.payment_status='refunded'
        payment.refund_status='refunded'
    else:
        payment.status=order.payment_status='failed'
        payment.refund_status='not_required'
    audit(db,user,'cancel_order',order.id)

@router.post('/orders/{order_id}/cancel')
def cancel(order_id:str,user:User=Depends(get_user),db:Session=Depends(get_db)):
    order=find(db,Order,order_id)
    if user.role!='admin' and order.user_id!=user.id:raise HTTPException(404,'Order not found.')
    cancel_order(db,order,user)
    db.commit()
    db.refresh(order)
    return order_data(db,order)

@router.put('/orders/{order_id}/status')
def change_status(order_id:str,data:dict,admin:User=Depends(get_admin),db:Session=Depends(get_db)):
    order=find(db,Order,order_id)
    target=data.get('status')
    if target=='cancelled':cancel_order(db,order,admin)
    elif target==order.status:return order_data(db,order)
    elif order.status not in STATUSES or target not in STATUSES or STATUSES.index(target)!=STATUSES.index(order.status)+1:raise HTTPException(422,'Follow pending → confirmed → processing → shipped → delivered.')
    else:
        old=order.status
        result=db.execute(update(Order).where(Order.id==order.id,Order.status==old).values(status=target))
        if result.rowcount!=1:raise HTTPException(409,'This order changed. Refresh and retry.')
        if target=='delivered' and order.payment_method=='cod' and order.payment_status=='pending':
            order.payment_status='successful'
            db.query(Payment).filter_by(order_id=order.id).update({'status':'successful'})
        audit(db,admin,'order_status',f'{order.id}: {target}')
    db.commit()
    db.refresh(order)
    return order_data(db,order)

@router.post('/products/{product_id}/reviews',status_code=201)
def submit_review(product_id:int,data:dict,user:User=Depends(get_customer),db:Session=Depends(get_db)):
    find(db,Product,product_id)
    eligible=db.query(OrderItem).join(Order).filter(Order.user_id==user.id,Order.status=='delivered',OrderItem.product_id==product_id).first()
    if not eligible:raise HTTPException(403,'Reviews are available after an order containing the product is delivered.')
    if db.query(Review).filter_by(product_id=product_id,user_id=user.id).first():raise HTTPException(409,'You already reviewed this product.')
    review=Review(product_id=product_id,user_id=user.id,rating=number(data,'rating',integer=True,minimum=1,maximum=5),text=text_field(data,'text',2000))
    db.add(review)
    db.commit()
    return {**record(review,('user_id',)),'name':user.name}

@router.get('/admin/customers')
def customers(search:str='',admin:User=Depends(get_admin),db:Session=Depends(get_db)):
    query=db.query(User).filter_by(role='customer')
    if search:query=query.filter(or_(User.name.ilike(f'%{search[:100]}%'),User.email.ilike(f'%{search[:100]}%'),User.id.ilike(f'%{search[:100]}%')))
    results=[]
    for customer in query.order_by(User.created_at.desc()):
        count,total=db.query(func.count(Order.id),func.sum(Order.total)).filter(Order.user_id==customer.id,Order.status!='cancelled',Order.payment_status!='refunded').one()
        results.append({**user_data(customer),'total_orders':count,'total_purchases':rounded(total or 0)})
    return results

@router.get('/admin/customers/{customer_id}')
def customer_detail(customer_id:str,admin:User=Depends(get_admin),db:Session=Depends(get_db)):
    if not CUSTOMER_ID_RE.fullmatch(customer_id):raise HTTPException(422,'Invalid customer ID.')
    customer=find(db,User,customer_id)
    if customer.role!='customer':raise HTTPException(404,'Customer not found.')
    return {'customer':user_data(customer),'orders':[order_data(db,o) for o in db.query(Order).filter_by(user_id=customer.id).order_by(Order.created_at.desc())]}

@router.put('/admin/customers/{customer_id}')
def customer_status(customer_id:str,data:dict,admin:User=Depends(get_admin),db:Session=Depends(get_db)):
    customer=find(db,User,customer_id)
    if customer.role!='customer' or data.get('status') not in ('active','inactive'):raise HTTPException(422,'Choose active or inactive for a customer account.')
    customer.status=data['status']
    audit(db,admin,'customer_status',f'{customer.id}: {customer.status}')
    db.commit()
    return user_data(customer)

@router.get('/admin/payments')
def payments(admin:User=Depends(get_admin),db:Session=Depends(get_db)):
    return [{**record(p),'simulated':True,'customer_name':db.get(User,p.user_id).name} for p in db.query(Payment).order_by(Payment.created_at.desc())]

@router.put('/admin/payments/{transaction_id}')
def payment_status(transaction_id:str,data:dict,admin:User=Depends(get_admin),db:Session=Depends(get_db)):
    if not TRANSACTION_ID_RE.fullmatch(transaction_id):raise HTTPException(422,'Invalid transaction ID.')
    payment=find(db,Payment,transaction_id)
    target=data.get('status')
    allowed={'pending':('successful','failed'),'failed':('successful',),'successful':('refunded',),'refunded':()}
    if target==payment.status:return record(payment)
    if target not in allowed.get(payment.status,()):raise HTTPException(422,'This payment transition is not allowed.')
    order=find(db,Order,payment.order_id)
    if order.status=='cancelled' and target=='successful':raise HTTPException(422,'A cancelled order cannot receive payment.')
    payment.status=order.payment_status=target
    payment.refund_status='refunded' if target=='refunded' else 'none'
    audit(db,admin,'payment_status',f'{payment.id}: {target}; simulated')
    db.commit()
    return record(payment)

@router.get('/inventory')
def inventory(search:str='',admin:User=Depends(get_admin),db:Session=Depends(get_db)):
    query=db.query(Product).filter_by(status='active')
    if search:query=query.filter(or_(Product.name.ilike(f'%{search[:100]}%'),Product.sku.ilike(f'%{search[:100]}%')))
    products=query.all()
    movements=[{**record(m),'product_name':db.get(Product,m.product_id).name} for m in db.query(InventoryTransaction).order_by(InventoryTransaction.created_at.desc(),InventoryTransaction.id.desc()).limit(250)]
    return {'items':[product_data(db,p) for p in products],'movements':movements,'valuation':rounded(sum(p.price*p.stock for p in products)),'low_stock':sum(0<p.stock<=p.min_stock for p in products),'out_of_stock':sum(p.stock==0 for p in products)}

@router.post('/inventory/{product_id}/restock')
def restock(product_id:int,data:dict,admin:User=Depends(get_admin),db:Session=Depends(get_db)):
    product=find(db,Product,product_id)
    quantity=number(data,'quantity',integer=True,minimum=1,maximum=100000)
    reason=text_field(data,'reason',200,False) or 'Administrator restock'
    db.execute(update(Product).where(Product.id==product.id).values(stock=Product.stock+quantity))
    db.add(InventoryTransaction(product_id=product.id,quantity=quantity,reason=reason))
    audit(db,admin,'restock',f'{product.sku}: +{quantity}')
    db.commit()
    db.refresh(product)
    return product_data(db,product)

@router.get('/coupons')
def coupons(admin:User=Depends(get_admin),db:Session=Depends(get_db)):
    return [record(c) for c in db.query(Coupon).order_by(Coupon.id.desc())]

def coupon_values(data,current=None):
    base=record(current) if current else {}
    base.update(data)
    code=text_field(base,'code',30).upper()
    if not re.fullmatch(r'[A-Z0-9_-]{3,30}',code):raise HTTPException(422,'Coupon code must contain 3–30 letters, digits, hyphens or underscores.')
    if not isinstance(base.get('active',True),bool):raise HTTPException(422,'Coupon active must be true or false.')
    return {'code':code,'discount_percent':number(base,'discount_percent',minimum=.01,maximum=100),'min_order':number(base,'min_order',0),'max_discount':number(base,'max_discount',1000),'active':base.get('active',True)}

@router.post('/coupons',status_code=201)
def create_coupon(data:dict,admin:User=Depends(get_admin),db:Session=Depends(get_db)):
    values=coupon_values(data)
    if db.query(Coupon).filter_by(code=values['code']).first():raise HTTPException(409,'Coupon already exists.')
    coupon=Coupon(**values)
    db.add(coupon)
    audit(db,admin,'create_coupon',coupon.code)
    db.commit()
    return record(coupon)

@router.put('/coupons/{coupon_id}')
def edit_coupon(coupon_id:int,data:dict,admin:User=Depends(get_admin),db:Session=Depends(get_db)):
    coupon=find(db,Coupon,coupon_id)
    values=coupon_values(data,coupon)
    if db.query(Coupon).filter(Coupon.code==values['code'],Coupon.id!=coupon.id).first():raise HTTPException(409,'Coupon already exists.')
    for key,value in values.items():setattr(coupon,key,value)
    audit(db,admin,'update_coupon',coupon.code)
    db.commit()
    return record(coupon)

@router.get('/settings')
def settings(db:Session=Depends(get_db)):
    return settings_data(db)

@router.put('/settings')
def update_settings(data:dict,admin:User=Depends(get_admin),db:Session=Depends(get_db)):
    values=settings_data(db)
    if 'store_name' in data:values['store_name']=text_field(data,'store_name',80)
    for key in ('delivery_charge','free_delivery_threshold'):
        if key in data:values[key]=number(data,key)
    for key,value in values.items():
        existing=db.get(Setting,key)
        if existing:existing.value=value
        else:db.add(Setting(key=key,value=value))
    audit(db,admin,'settings_update','Store and delivery settings updated')
    db.commit()
    return values
