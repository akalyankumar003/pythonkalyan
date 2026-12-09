"""Use a disposable SQLite database; never mutate the application's database."""
import os
import tempfile
import uuid

import pytest

_storage = tempfile.TemporaryDirectory(prefix='shopintel-test-')
os.environ['DATABASE_URL'] = 'sqlite:///' + _storage.name + '/test.db'
os.environ['EXPORT_DIR'] = _storage.name + '/exports'
os.environ['APP_ENV'] = 'development'
os.environ['SEED_DEMO'] = 'true'


@pytest.fixture(scope='session')
def client():
    from fastapi.testclient import TestClient
    from app.main import app
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope='session', autouse=True)
def dispose_test_database():
    yield
    from app.database import engine
    engine.dispose()


@pytest.fixture(autouse=True)
def clear_rate_limiter():
    from app.security import _attempts
    _attempts.clear()
    yield
    _attempts.clear()


@pytest.fixture(scope='session')
def admin_headers(client):
    r = client.post('/api/auth/login', json={'username':'admin','password':'admin','role':'admin'})
    assert r.status_code == 200, r.text
    return {'Authorization':'Bearer ' + r.json()['token']}


@pytest.fixture
def customer_factory(client):
    def create():
        data = {'name':'Test Customer', 'email':uuid.uuid4().hex+'@example.test',
                'mobile':'9876543210', 'password':'TestShop123!',
                'confirm_password':'TestShop123!', 'terms':True}
        r = client.post('/api/auth/register', json=data)
        assert r.status_code in (200,201), r.text
        return {'user':r.json()['user'], 'headers':{'Authorization':'Bearer '+r.json()['token']}, 'registration':data}
    return create


@pytest.fixture
def customer(customer_factory):
    return customer_factory()


@pytest.fixture
def product_factory(client, admin_headers):
    category = client.get('/api/categories').json()[0]['id']
    def create(**overrides):
        data = {'sku':'TEST-'+uuid.uuid4().hex[:10].upper(), 'name':'Test product '+uuid.uuid4().hex[:6],
                'brand':'Test Brand', 'category_id':category, 'description':'Isolated test product',
                'specifications':{'material':'Test material'}, 'original_price':1500,
                'price':1000,'tax_rate':18,'stock':20,'min_stock':5,'supplier':'Demo Supplier',
                'image':'/products/test.webp','images':[],'status':'active'}
        data.update(overrides)
        r = client.post('/api/products',headers=admin_headers,json=data)
        assert r.status_code in (200,201),r.text
        return r.json()
    return create


@pytest.fixture
def address():
    return {'name':'Test Customer','phone':'9876543210','email':'test@example.test','house':'12',
            'street':'Demo Street','city':'Hyderabad','state':'Telangana','pincode':'500001'}
