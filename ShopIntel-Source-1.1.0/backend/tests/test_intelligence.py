import csv
import io

import pytest
from fastapi import HTTPException


@pytest.mark.parametrize('url', [
    'http://books.toscrape.com/catalogue/example/index.html',
    'https://books.toscrape.com.evil.test/catalogue/example/index.html',
    'https://books.toscrape.com@127.0.0.1/catalogue/example/index.html',
    'https://books.toscrape.com:bad/catalogue/example/index.html',
    'https://books.toscrape.com/catalogue/example/index.html?redirect=http://localhost',
    'https://books.toscrape.com/catalogue/../index.html',
])
def test_source_url_cannot_escape_allowlist(url):
    from app.intelligence import permitted_url
    with pytest.raises(HTTPException) as error:
        permitted_url(url)
    assert error.value.status_code == 422


def test_live_extraction_preserves_description_and_gbp(monkeypatch):
    from app import intelligence as intel
    body = '<div class="product_main"><h1>Example Book</h1><p class="price_color">£23.45</p></div><table><tr><th>UPC</th><td>ISBN-DEMO</td></tr></table><div id="product_description"></div><p>Demonstration book description.</p>'
    calls = []
    def fetch(url, allow_missing=False):
        calls.append(url)
        return 'User-agent: *\nAllow: /' if url.endswith('/robots.txt') else body
    monkeypatch.setattr(intel, 'fetch_bounded', fetch)
    monkeypatch.setattr(intel, '_last_live_request', 0)
    monkeypatch.setattr(intel, '_robots_cache', None)
    result = intel.live_extract('https://books.toscrape.com/catalogue/example-book_1/index.html')
    assert result['name'] == 'Example Book'
    assert result['price'] == 23.45 and result['currency'] == 'GBP'
    assert result['model'] == 'ISBN-DEMO'
    assert result['description'] == 'Demonstration book description.'
    assert result['is_demo'] is True
    assert calls[0].endswith('/robots.txt')


def test_live_extraction_obeys_robots_denial(monkeypatch):
    from app import intelligence as intel
    monkeypatch.setattr(intel, 'fetch_bounded', lambda *args, **kwargs: 'User-agent: *\nDisallow: /')
    monkeypatch.setattr(intel, '_last_live_request', 0)
    monkeypatch.setattr(intel, '_robots_cache', None)
    with pytest.raises(HTTPException) as error:
        intel.live_extract('https://books.toscrape.com/catalogue/example-book_1/index.html')
    assert error.value.status_code == 403


def test_live_extraction_handles_missing_price(monkeypatch):
    from app import intelligence as intel
    monkeypatch.setattr(intel, 'fetch_bounded', lambda url, **kwargs: None if url.endswith('/robots.txt') else '<div class="product_main"><h1>Book</h1></div>')
    monkeypatch.setattr(intel, '_last_live_request', 0)
    monkeypatch.setattr(intel, '_robots_cache', None)
    with pytest.raises(HTTPException) as error:
        intel.live_extract('https://books.toscrape.com/catalogue/example-book_1/index.html')
    assert error.value.status_code == 422


@pytest.mark.parametrize('query', ['start=not-a-date','start=2026-13-01','start=2026-12-02&end=2026-12-01'])
def test_invalid_report_dates_return_validation_error(client, admin_headers, query):
    assert client.get('/api/reports/daily?'+query, headers=admin_headers).status_code == 422


def test_empty_reports_are_well_formed(client, admin_headers):
    path='/api/reports/daily?start=1900-01-01&end=1900-01-02'
    result=client.get(path+'&format=json',headers=admin_headers)
    assert result.status_code==200 and result.json()['rows']==[]
    result=client.get(path+'&format=csv',headers=admin_headers)
    assert result.status_code==200
    rows=list(csv.reader(io.StringIO(result.text.lstrip('\ufeff'))))
    assert len(rows)==1 and 'revenue' in rows[0]


def test_spreadsheet_formula_cells_escaped():
    from app.intelligence import csv_safe
    for value in ['=SUM(A1:A2)','+cmd','-formula','@SUM(A1:A2)','\tformula']:
        assert csv_safe(value).startswith("'")
    assert csv_safe(-15)==-15
    assert csv_safe('ordinary text')=='ordinary text'


def test_foreign_prices_are_not_compared_to_inr(client, admin_headers, product_factory):
    from app.database import SessionLocal
    from app.models import ScrapedProduct
    product=product_factory()
    with SessionLocal() as db:
        db.add(ScrapedProduct(product_id=product['id'],name=product['name'],brand='Test',model='DEMO',description='Demo',price=10,currency='GBP',url='https://books.toscrape.com/catalogue/example_1/index.html',source='Sandbox test',is_demo=True))
        db.commit()
    records=client.get('/api/comparisons',headers=admin_headers).json()
    row=next(row for row in records if row['product_id']==product['id'])
    assert row['currency']=='GBP' and row['difference'] is None
