from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, ForeignKey, JSON, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship
from .database import Base

def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)

class User(Base):
    __tablename__ = 'customers'
    id = Column(String, primary_key=True)
    name = Column(String(100), nullable=False)
    email = Column(String(254), unique=True, nullable=False, index=True)
    mobile = Column(String(10), nullable=False)
    password_hash = Column(String, nullable=False)
    role = Column(String, default='customer', nullable=False)
    status = Column(String, default='active', nullable=False)
    created_at = Column(DateTime, default=now)
    cart_coupon = Column(String)
    recent = Column(JSON, default=list)
    password_changed = Column(Boolean, default=False)

class AdminProfile(Base):
    __tablename__ = 'admins'
    user_id = Column(String, ForeignKey('customers.id'), primary_key=True)
    username = Column(String, unique=True, nullable=False)

class Category(Base):
    __tablename__ = 'categories'
    id = Column(Integer, primary_key=True)
    name = Column(String(100), unique=True, nullable=False)
    tax_rate = Column(Float, default=18)

class Product(Base):
    __tablename__ = 'products'
    id = Column(Integer, primary_key=True)
    sku = Column(String(40), unique=True, nullable=False, index=True)
    name = Column(String(180), nullable=False, index=True)
    brand = Column(String(100), default='ShopIntel')
    category_id = Column(Integer, ForeignKey('categories.id'), nullable=False, index=True)
    description = Column(String, default='')
    specifications = Column(JSON, default=dict)
    original_price = Column(Float, nullable=False)
    price = Column(Float, nullable=False)
    tax_rate = Column(Float, default=18)
    stock = Column(Integer, nullable=False, default=0)
    min_stock = Column(Integer, default=5)
    supplier = Column(String(100), default='Demo supplier')
    image = Column(String, default='')
    images = Column(JSON, default=list)
    status = Column(String, default='active', index=True)
    created_at = Column(DateTime, default=now)
    updated_at = Column(DateTime, default=now, onupdate=now)
    category_rel = relationship('Category')
    __table_args__ = (CheckConstraint('stock >= 0'), CheckConstraint('price >= 0'), CheckConstraint('original_price >= price'))

class ProductImage(Base):
    __tablename__ = 'product_images'
    id = Column(Integer, primary_key=True)
    product_id = Column(Integer, ForeignKey('products.id'), nullable=False, index=True)
    url = Column(String, nullable=False)
    alt = Column(String, default='')

class Address(Base):
    __tablename__ = 'addresses'
    id = Column(Integer, primary_key=True)
    user_id = Column(String, ForeignKey('customers.id'), nullable=False, index=True)
    name = Column(String)
    phone = Column(String)
    email = Column(String)
    house = Column(String)
    street = Column(String)
    city = Column(String)
    state = Column(String)
    pincode = Column(String)

class CartItem(Base):
    __tablename__ = 'cart_items'
    user_id = Column(String, ForeignKey('customers.id'), primary_key=True)
    product_id = Column(Integer, ForeignKey('products.id'), primary_key=True)
    quantity = Column(Integer, nullable=False)
    __table_args__ = (CheckConstraint('quantity > 0'),)

class Wishlist(Base):
    __tablename__ = 'wishlists'
    user_id = Column(String, ForeignKey('customers.id'), primary_key=True)
    product_id = Column(Integer, ForeignKey('products.id'), primary_key=True)

class Order(Base):
    __tablename__ = 'orders'
    id = Column(String, primary_key=True)
    user_id = Column(String, ForeignKey('customers.id'), nullable=False, index=True)
    subtotal = Column(Float, nullable=False)
    discount = Column(Float, default=0)
    tax = Column(Float, default=0)
    delivery = Column(Float, default=0)
    total = Column(Float, nullable=False)
    payment_method = Column(String, nullable=False)
    payment_status = Column(String, nullable=False)
    status = Column(String, default='pending', index=True)
    address = Column(JSON, default=dict)
    created_at = Column(DateTime, default=now, index=True)
    idempotency_key = Column(String)
    items = relationship('OrderItem', back_populates='order', cascade='all, delete-orphan')
    __table_args__ = (UniqueConstraint('user_id', 'idempotency_key'),)

class OrderItem(Base):
    __tablename__ = 'order_items'
    id = Column(Integer, primary_key=True)
    order_id = Column(String, ForeignKey('orders.id'), nullable=False, index=True)
    product_id = Column(Integer, ForeignKey('products.id'), nullable=False)
    name = Column(String, nullable=False)
    category = Column(String, nullable=False)
    price = Column(Float, nullable=False)
    quantity = Column(Integer, nullable=False)
    tax_rate = Column(Float, nullable=False)
    image = Column(String, default='')
    order = relationship('Order', back_populates='items')

class Payment(Base):
    __tablename__ = 'payments'
    id = Column(String, primary_key=True)
    order_id = Column(String, ForeignKey('orders.id'), nullable=False, unique=True)
    user_id = Column(String, ForeignKey('customers.id'), nullable=False, index=True)
    method = Column(String, nullable=False)
    amount = Column(Float, nullable=False)
    status = Column(String, nullable=False)
    refund_status = Column(String, default='none')
    created_at = Column(DateTime, default=now)

class Review(Base):
    __tablename__ = 'reviews'
    id = Column(Integer, primary_key=True)
    product_id = Column(Integer, ForeignKey('products.id'), nullable=False, index=True)
    user_id = Column(String, ForeignKey('customers.id'), nullable=False)
    rating = Column(Integer, nullable=False)
    text = Column(String, nullable=False)
    created_at = Column(DateTime, default=now)
    __table_args__ = (UniqueConstraint('user_id', 'product_id'), CheckConstraint('rating >= 1 AND rating <= 5'))

class Coupon(Base):
    __tablename__ = 'coupons'
    id = Column(Integer, primary_key=True)
    code = Column(String, unique=True, nullable=False)
    discount_percent = Column(Float, nullable=False)
    min_order = Column(Float, default=0)
    max_discount = Column(Float, default=1000)
    active = Column(Boolean, default=True)

class InventoryTransaction(Base):
    __tablename__ = 'inventory_transactions'
    id = Column(Integer, primary_key=True)
    product_id = Column(Integer, ForeignKey('products.id'), nullable=False, index=True)
    quantity = Column(Integer, nullable=False)
    reason = Column(String)
    created_at = Column(DateTime, default=now)

class ScrapedProduct(Base):
    __tablename__ = 'scraped_products'
    id = Column(Integer, primary_key=True)
    product_id = Column(Integer, ForeignKey('products.id'), index=True)
    name = Column(String)
    brand = Column(String)
    model = Column(String)
    description = Column(String, default='')
    price = Column(Float)
    currency = Column(String, default='INR')
    url = Column(String)
    source = Column(String)
    is_demo = Column(Boolean, default=True)
    created_at = Column(DateTime, default=now)

class PriceHistory(Base):
    __tablename__ = 'price_history'
    id = Column(Integer, primary_key=True)
    product_id = Column(Integer, ForeignKey('products.id'), index=True)
    price = Column(Float)
    source = Column(String)
    created_at = Column(DateTime, default=now)

class AuditLog(Base):
    __tablename__ = 'audit_logs'
    id = Column(Integer, primary_key=True)
    user_id = Column(String, ForeignKey('customers.id'), nullable=True)
    action = Column(String)
    details = Column(String)
    created_at = Column(DateTime, default=now)

class Setting(Base):
    __tablename__ = 'settings'
    key = Column(String, primary_key=True)
    value = Column(JSON)
