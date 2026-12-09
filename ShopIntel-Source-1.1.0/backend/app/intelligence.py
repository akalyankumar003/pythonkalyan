"""Stored-data analytics, review analysis, permitted extraction and exports.

Revenue is order value including tax/delivery, excluding cancellations and
refunded payments. Merchandise charts exclude tax/delivery. All payment and
catalog records in the seeded application are an academic demonstration.
"""
from __future__ import annotations

import csv
import html
import json
import math
import os
import re
import statistics
import threading
import time
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Literal
from urllib.parse import urlparse
from urllib.robotparser import RobotFileParser
from uuid import uuid4

import requests
from bs4 import BeautifulSoup
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .database import get_db
from .models import (AuditLog, Category, InventoryTransaction, Order, OrderItem,
                     Payment, PriceHistory, Product, Review, ScrapedProduct, User)
from .security import get_admin

router = APIRouter(tags=['Business intelligence'])
EXCLUDED_STATUSES = {'cancelled', 'canceled', 'refunded'}
STOP_WORDS = set('a an and are as at be been but by can could did do does for from had has have i if in into is it its just me more most my of on or our really so some than that the their them there these they this to too very was we were what when which who will with would you your product item bought buy purchase purchased received using use one also much get got good nice great excellent bad poor'.split())
PREFERENCE_TERMS = set('battery camera quality comfortable comfort sound display screen fit delivery design durable lightweight fast value performance soft smooth useful sturdy reliable packaging'.split())
COMPLAINT_TERMS = set('broken damaged slow late delay delayed expensive small tight loose noisy noise missing stopped scratch scratches weak defective uncomfortable heavy heating faulty'.split())


def iso(value):
    return value.isoformat() if hasattr(value, 'isoformat') else str(value)


def money(value):
    number = float(value)
    return round(number, 2) if math.isfinite(number) else 0.0


def date_window(start=None, end=None):
    values = []
    for label, value in [('start', start), ('end', end)]:
        if not value:
            values.append(None)
            continue
        if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', value):
            raise HTTPException(422, f'{label} must use YYYY-MM-DD.')
        try:
            values.append(datetime.strptime(value, '%Y-%m-%d'))
        except ValueError:
            raise HTTPException(422, f'{label} is not a valid calendar date.')
    if values[0] and values[1] and values[0] > values[1]:
        raise HTTPException(422, 'Start date must be on or before end date.')
    return values[0], values[1] + timedelta(days=1) if values[1] else None


def dated(query, column, start=None, end=None):
    lower, upper = date_window(start, end)
    if lower:
        query = query.filter(column >= lower)
    if upper:
        query = query.filter(column < upper)
    return query


def order_frames(db: Session, start=None, end=None):
    rows = dated(db.query(Order), Order.created_at, start, end).all()
    all_orders = [{
        key: getattr(order, key) for key in (
            'id', 'user_id', 'subtotal', 'discount', 'tax', 'delivery', 'total',
            'status', 'payment_status', 'payment_method', 'created_at',
        )
    } for order in rows]
    eligible = [
        order for order in all_orders
        if order['status'].lower() not in EXCLUDED_STATUSES
        and order['payment_status'].lower() != 'refunded'
    ]
    eligible_ids = {order['id'] for order in eligible}
    lookup = {order['id']: order for order in eligible}
    item_rows = db.query(OrderItem).filter(OrderItem.order_id.in_(eligible_ids)).all() if eligible_ids else []
    items = []
    for item in item_rows:
        order = lookup[item.order_id]
        ratio = 1 - float(order['discount']) / float(order['subtotal']) if order['subtotal'] else 1
        items.append({'product_id': item.product_id, 'name': item.name, 'category': item.category,
                      'quantity': item.quantity, 'revenue': money(float(item.price) * item.quantity * ratio)})
    return all_orders, eligible, items


def analytics_data(db: Session, start=None, end=None):
    all_orders, orders, items = order_frames(db, start, end)
    products = db.query(Product).filter(Product.status != 'archived').all()
    customers = db.query(User).filter(User.role == 'customer').all()
    payments = dated(db.query(Payment), Payment.created_at, start, end).all()
    prices = [float(product.price) for product in products]
    stocks = [float(product.stock) for product in products]
    revenue = sum(float(order['total']) for order in orders)
    monthly, daily, category, best, methods, statuses, trends, segments = [], [], [], [], [], [], [], []
    repeat_customers = 0
    if orders:
        monthly_orders, daily_orders, method_counts = defaultdict(list), defaultdict(list), Counter()
        customer_spending, monthly_customers = defaultdict(list), defaultdict(set)
        for order in orders:
            month = order['created_at'].strftime('%Y-%m')
            day = order['created_at'].strftime('%Y-%m-%d')
            monthly_orders[month].append(order)
            daily_orders[day].append(order)
            method_counts[order['payment_method']] += 1
            customer_spending[order['user_id']].append(order)
            monthly_customers[month].add(order['user_id'])
        monthly = [{'name': month, 'revenue': money(sum(float(order['total']) for order in rows)),
                    'orders': len(rows)} for month, rows in sorted(monthly_orders.items())]
        daily = [{'name': day, 'revenue': money(sum(float(order['total']) for order in rows))}
                 for day, rows in sorted(daily_orders.items())]
        methods = [{'name': name, 'value': count} for name, count in sorted(method_counts.items())]
        repeat_customers = sum(len(rows) > 1 for rows in customer_spending.values())
        segment_totals = {name: {'customers': 0, 'revenue': 0.0}
                          for name in ('Everyday', 'Engaged', 'High value')}
        for customer_orders in customer_spending.values():
            customer_revenue = sum(float(order['total']) for order in customer_orders)
            segment = ('Everyday' if customer_revenue <= 10000 else
                       'Engaged' if customer_revenue <= 50000 else 'High value')
            segment_totals[segment]['customers'] += 1
            segment_totals[segment]['revenue'] += customer_revenue
        segments = [{'name': name, 'customers': values['customers'],
                     'revenue': money(values['revenue'])} for name, values in segment_totals.items()]
        trends = [{'name': month, 'customers': len(user_ids)}
                  for month, user_ids in sorted(monthly_customers.items())]
    if all_orders:
        status_counts = Counter(order['status'] for order in all_orders)
        statuses = [{'name': name, 'value': count} for name, count in sorted(status_counts.items())]
    if items:
        category_totals, product_totals = defaultdict(float), {}
        for item in items:
            category_totals[item['category']] += item['revenue']
            key = (item['product_id'], item['name'])
            totals = product_totals.setdefault(key, {'quantity': 0, 'revenue': 0.0})
            totals['quantity'] += item['quantity']
            totals['revenue'] += item['revenue']
        category = [{'name': name, 'revenue': money(value)} for name, value in
                    sorted(category_totals.items(), key=lambda entry: entry[1], reverse=True)]
        best = [{'product_id': product_id, 'name': name, 'quantity': values['quantity'],
                 'revenue': money(values['revenue'])} for (product_id, name), values in
                sorted(product_totals.items(), key=lambda entry: entry[1]['quantity'], reverse=True)[:8]]
    low = sum(0 < p.stock <= p.min_stock for p in products)
    out = sum(p.stock == 0 for p in products)
    sold = sum(item['quantity'] for item in items)
    ending = sum(stocks)
    price_stats = {}
    if prices:
        price_stats = {
            'mean': money(statistics.mean(prices)),
            'median': money(statistics.median(prices)),
            'min': money(min(prices)),
            'max': money(max(prices)),
            'std': money(statistics.pstdev(prices)),
        }
    return {
        'kpis': {'revenue': money(revenue), 'customers': len(customers), 'products': len(products), 'orders': len(all_orders),
                 'pending_orders': sum(order['status'].lower() == 'pending' for order in all_orders),
                 'low_stock': low + out, 'completed_payments': sum(p.status.lower() in {'successful', 'completed', 'paid'} for p in payments),
                 'average_order': money(revenue / len(orders)) if orders else 0},
        'monthly_sales': monthly, 'daily_revenue': daily, 'category_sales': category, 'best_sellers': best,
        'inventory_distribution': [{'name': 'Healthy', 'value': len(products) - low - out}, {'name': 'Low stock', 'value': low}, {'name': 'Out of stock', 'value': out}],
        'customer_trends': trends, 'payment_methods': methods, 'order_status': statuses,
        'price_stats': {key: price_stats.get(key, 0) for key in ('mean', 'median', 'min', 'max', 'std')},
        'inventory_stats': {'total_units': int(ending), 'mean_units': money(statistics.mean(stocks)) if stocks else 0, 'valuation': money(sum(float(p.price) * p.stock for p in products))},
        'segments': segments, 'repeat_customers': repeat_customers, 'inventory_turnover': round(sold / ((ending + sold / 2) or 1), 3),
        'definitions': {'revenue': 'Non-cancelled, non-refunded order value including tax and delivery; not cash collected.',
                        'category_revenue': 'Merchandise revenue after allocated discounts; excludes tax and delivery.',
                        'inventory_turnover': 'Unit estimate: units sold / (ending stock + half of units sold).',
                        'date_filter': 'Date ranges filter transactions. Customer, product and stock cards show current records.'},
        'is_demo': True,
    }


@router.get('/analytics')
def analytics(start: str | None = None, end: str | None = None, db: Session = Depends(get_db), admin=Depends(get_admin)):
    return analytics_data(db, start, end)


def review_data(db: Session, start=None, end=None):
    rows = dated(db.query(Review), Review.created_at, start, end).order_by(Review.created_at.desc()).all()
    products = {p.id: p.name for p in db.query(Product).all()}
    users = {u.id: u.name for u in db.query(User).all()}
    keywords, complaints, preferences = Counter(), Counter(), Counter()
    reviews = []
    for review in rows:
        words = [word for word in re.findall(r'[a-z]{3,}', review.text.lower()) if word not in STOP_WORDS]
        keywords.update(words)
        complaints.update(word for word in words if word in COMPLAINT_TERMS)
        if review.rating >= 4:
            preferences.update(word for word in words if word in PREFERENCE_TERMS)
        reviews.append({'id': review.id, 'product_name': products.get(review.product_id, 'Archived product'),
                        'customer_name': users.get(review.user_id, 'Customer'), 'rating': review.rating,
                        'text': review.text, 'created_at': iso(review.created_at)})
    def counts(counter):
        return [{'word': word, 'count': count} for word, count in counter.most_common()]
    ratings = Counter(review.rating for review in rows)
    return {'total': len(rows), 'average_rating': round(sum(r.rating for r in rows) / len(rows), 2) if rows else 0,
            'keywords': counts(keywords), 'rating_distribution': [{'rating': value, 'count': ratings[value]} for value in range(1, 6)],
            'reviews': reviews, 'complaints': counts(complaints), 'preferences': counts(preferences),
            'method': 'Lowercasing, tokenization, stop-word removal and Counter. Complaint/preference terms are approximate signals, not a trained sentiment model.'}


@router.get('/reviews/intelligence')
def reviews_intelligence(db: Session = Depends(get_db), admin=Depends(get_admin)):
    return review_data(db)


def comparison_data(db: Session, start=None, end=None):
    rows = dated(db.query(ScrapedProduct), ScrapedProduct.created_at, start, end).order_by(ScrapedProduct.created_at.desc(), ScrapedProduct.id.desc()).all()
    products = {p.id: p for p in db.query(Product).all()}
    latest, lowest = {}, {}
    for row in rows:
        latest.setdefault((row.product_id, row.source, row.currency), row)
    for row in latest.values():
        key = (row.product_id, row.currency)
        own = float(products[row.product_id].price) if row.product_id in products and row.currency == 'INR' else float(row.price)
        lowest[key] = min(lowest.get(key, own), float(row.price), own)
    result = []
    for row in latest.values():
        product = products.get(row.product_id)
        own = float(product.price) if product else None
        result.append({'id': row.id, 'product_id': row.product_id, 'product_name': product.name if product else row.name,
                       'extracted_name': row.name, 'brand': row.brand, 'model': row.model, 'description': row.description,
                       'our_price': own, 'source': row.source, 'price': float(row.price), 'currency': row.currency,
                       'difference': money(float(row.price) - own) if own is not None and row.currency == 'INR' else None,
                       'lowest_price': lowest[(row.product_id, row.currency)], 'url': row.url, 'is_demo': row.is_demo, 'created_at': iso(row.created_at)})
    return result


@router.get('/comparisons')
def comparisons(db: Session = Depends(get_db), admin=Depends(get_admin)):
    return comparison_data(db)


class ScrapeRequest(BaseModel):
    source: Literal['demo', 'live'] = 'demo'
    product_id: int = Field(gt=0)
    url: str | None = Field(default=None, max_length=2048)


USER_AGENT = 'ShopIntelAcademicDemo/1.0'
_request_lock = threading.Lock()
_last_live_request = 0
_robots_cache = None
MAX_HTML_BYTES = 1024 * 1024


def permitted_url(url):
    try:
        parsed = urlparse(url)
        port = parsed.port
    except ValueError:
        raise HTTPException(422, 'Enter a valid approved product URL.')
    if (parsed.scheme != 'https' or parsed.hostname != 'books.toscrape.com' or parsed.username or parsed.password
            or port not in (None, 443) or parsed.query or parsed.fragment
            or not re.fullmatch(r'/catalogue/[A-Za-z0-9_-]+/index\.html', parsed.path)):
        raise HTTPException(422, 'Only direct HTTPS product URLs at books.toscrape.com/catalogue/.../index.html are allowed.')
    return url


def fetch_bounded(url, allow_missing=False):
    try:
        with requests.get(url, headers={'User-Agent': USER_AGENT}, timeout=(4, 10), allow_redirects=False, stream=True) as response:
            if allow_missing and response.status_code == 404:
                return None
            if response.is_redirect:
                raise HTTPException(422, 'The approved source redirected. Use its direct HTTPS product URL.')
            if response.status_code in (401, 403, 429):
                raise HTTPException(502, 'The source restricted or rate-limited access. No bypass was attempted.')
            response.raise_for_status()
            content_type = response.headers.get('Content-Type', '').lower()
            if content_type and not any(kind in content_type for kind in ['text/html', 'text/plain', 'application/xhtml']):
                raise HTTPException(422, 'The source did not return HTML or text.')
            chunks, size = [], 0
            for chunk in response.iter_content(chunk_size=16384):
                size += len(chunk)
                if size > MAX_HTML_BYTES:
                    raise HTTPException(422, 'The source exceeds the one-megabyte extraction limit.')
                chunks.append(chunk)
            encoding = response.encoding if response.encoding and response.encoding.lower() != 'iso-8859-1' else 'utf-8'
            return b''.join(chunks).decode(encoding, errors='replace')
    except requests.RequestException:
        raise HTTPException(502, 'Could not retrieve the approved source. Use the local demonstration source or try again later.')


def live_extract(url):
    global _last_live_request, _robots_cache
    permitted_url(url)
    with _request_lock:
        current = time.monotonic()
        if current - _last_live_request < 10:
            raise HTTPException(429, 'Wait ten seconds between live extraction requests.')
        _last_live_request = current
    if _robots_cache is None or time.monotonic() - _robots_cache[0] > 3600:
        body = fetch_bounded('https://books.toscrape.com/robots.txt', allow_missing=True)
        parser = RobotFileParser()
        parser.parse(body.splitlines() if body is not None else [])
        _robots_cache = (time.monotonic(), parser, body is None)
    parser, missing = _robots_cache[1], _robots_cache[2]
    if not missing and not parser.can_fetch(USER_AGENT, url):
        raise HTTPException(403, 'The source robots.txt does not permit this path.')
    if (parser.crawl_delay(USER_AGENT) or parser.crawl_delay('*') or 0) > 10:
        raise HTTPException(422, 'The source requires a longer crawl delay. Use the offline demonstration source.')
    soup = BeautifulSoup(fetch_bounded(url), 'html.parser')
    title, price = soup.select_one('.product_main h1'), soup.select_one('.product_main .price_color')
    if title is None or price is None:
        raise HTTPException(422, 'The source is missing a product title or price.')
    matched = re.search(r'\d+(?:\.\d{1,2})?', price.get_text(strip=True).replace(',', ''))
    if not matched:
        raise HTTPException(422, 'Could not extract a valid price.')
    properties = {tr.th.get_text(strip=True): tr.td.get_text(strip=True) for tr in soup.select('table tr') if tr.th and tr.td}
    paragraph = soup.select_one('#product_description + p')
    return {'name': title.get_text(strip=True), 'brand': 'Books to Scrape', 'model': properties.get('UPC', ''),
            'description': paragraph.get_text(strip=True) if paragraph else '', 'price': float(matched.group()), 'currency': 'GBP',
            'url': url, 'source': 'Books to Scrape · sandbox', 'is_demo': True}


def demo_extract(product):
    sources = [('Demo Market', 1.04), ('Sample Store', 0.96), ('Practice Retail', 1.09)]
    fixture = '<main>' + ''.join(
        f'<article class="product" data-source="{source}"><h2>{html.escape(product.name)}</h2>'
        f'<span class="brand">{html.escape(product.brand)}</span><span class="sku">{html.escape(product.sku)}</span>'
        f'<span class="price">{money(float(product.price) * multiplier)}</span></article>' for source, multiplier in sources) + '</main>'
    soup = BeautifulSoup(fixture, 'html.parser')
    return [{'name': node.h2.get_text(strip=True), 'brand': node.select_one('.brand').get_text(strip=True),
             'model': node.select_one('.sku').get_text(strip=True), 'description': product.description,
             'price': float(node.select_one('.price').get_text()), 'currency': 'INR', 'source': node['data-source'],
             'url': f'/products/{product.id}', 'is_demo': True} for node in soup.select('article.product')]


@router.get('/scrape/sources')
def scrape_sources(admin=Depends(get_admin)):
    return [{'id': 'demo', 'name': 'Local demonstration catalog', 'is_demo': True, 'description': 'Synthetic INR HTML fixtures. No network access required.'},
            {'id': 'live', 'name': 'Books to Scrape', 'url': 'https://books.toscrape.com', 'is_demo': True,
             'description': 'Permitted scraping sandbox with fictional GBP prices. Select an exactly matching catalog title.'}]


@router.post('/scrape')
def scrape(payload: ScrapeRequest, db: Session = Depends(get_db), admin=Depends(get_admin)):
    product = db.get(Product, payload.product_id)
    if not product:
        raise HTTPException(404, 'Product not found.')
    if payload.source == 'live':
        if not payload.url:
            raise HTTPException(422, 'Provide an approved product URL.')
        extracted = live_extract(payload.url)
        normalize = lambda value: ' '.join(re.findall(r'[a-z0-9]+', value.lower()))
        if normalize(extracted['name']) != normalize(product.name):
            raise HTTPException(422, f"Extracted title '{extracted['name']}' does not match the selected product. Add the exact title to the catalog first.")
        rows = [extracted]
    else:
        rows = demo_extract(product)
    for row in rows:
        db.add(ScrapedProduct(product_id=product.id, **row))
        db.add(PriceHistory(product_id=product.id, price=row['price'], source=row['source']))
    db.add(AuditLog(user_id=admin.id, action='price_extraction', details=f'{payload.source}: {product.sku}, {len(rows)} records'))
    db.commit()
    return {'records': [row for row in comparison_data(db) if row['product_id'] == product.id],
            'mode': 'live_sandbox' if payload.source == 'live' else 'local_fixture',
            'message': 'Saved demonstration prices and price history. Foreign currencies are not converted to INR.'}


REPORT_KINDS = ('daily', 'monthly', 'products', 'categories', 'customers', 'inventory', 'low-stock', 'payments', 'comparisons', 'reviews')


def report_data(kind, db, start=None, end=None):
    date_window(start, end)
    _, orders, items = order_frames(db, start, end)
    if kind in {'daily', 'monthly'}:
        columns = ['date', 'orders', 'subtotal', 'discount', 'tax', 'delivery', 'revenue']
        groups = defaultdict(list)
        date_format = '%Y-%m-%d' if kind == 'daily' else '%Y-%m'
        for order in orders:
            groups[order['created_at'].strftime(date_format)].append(order)
        rows = []
        for date, grouped in sorted(groups.items()):
            rows.append({
                'date': date,
                'orders': len(grouped),
                'subtotal': money(sum(float(order['subtotal']) for order in grouped)),
                'discount': money(sum(float(order['discount']) for order in grouped)),
                'tax': money(sum(float(order['tax']) for order in grouped)),
                'delivery': money(sum(float(order['delivery']) for order in grouped)),
                'revenue': money(sum(float(order['total']) for order in grouped)),
            })
        return columns, rows
    if kind in {'products', 'categories'}:
        grouping = ['product_id', 'name'] if kind == 'products' else ['category']
        columns = grouping + ['quantity', 'revenue']
        grouped = {}
        for item in items:
            key = tuple(item[field] for field in grouping)
            totals = grouped.setdefault(key, {'quantity': 0, 'revenue': 0.0})
            totals['quantity'] += item['quantity']
            totals['revenue'] += item['revenue']
        rows = [dict(zip(grouping, key), quantity=values['quantity'], revenue=money(values['revenue']))
                for key, values in sorted(grouped.items(), key=lambda entry: entry[1]['revenue'], reverse=True)]
        return columns, rows
    if kind == 'customers':
        groups = defaultdict(list)
        for order in orders:
            groups[order['user_id']].append(order)
        columns = ['customer_id', 'name', 'email', 'mobile', 'status', 'registered_at', 'total_orders', 'total_purchases']
        rows = [{'customer_id': user.id, 'name': user.name, 'email': user.email, 'mobile': user.mobile, 'status': user.status,
                 'registered_at': iso(user.created_at), 'total_orders': len(groups[user.id]),
                 'total_purchases': money(sum(float(order['total']) for order in groups[user.id]))}
                for user in db.query(User).filter(User.role == 'customer').all()]
        return columns, rows
    if kind in {'inventory', 'low-stock'}:
        categories = {category.id: category.name for category in db.query(Category).all()}
        movements, later = Counter(), Counter()
        for movement in dated(db.query(InventoryTransaction), InventoryTransaction.created_at, start, end).all():
            movements[movement.product_id] += movement.quantity
        _, upper = date_window(start, end)
        if upper:
            for movement in db.query(InventoryTransaction).filter(InventoryTransaction.created_at >= upper).all():
                later[movement.product_id] += movement.quantity
        rows = []
        for product in db.query(Product).filter(Product.status != 'archived').all():
            stock = product.stock - later[product.id]
            if kind == 'low-stock' and stock > product.min_stock:
                continue
            rows.append({'product_id': product.id, 'sku': product.sku, 'name': product.name, 'category': categories.get(product.category_id, ''),
                         'stock': stock, 'minimum_stock': product.min_stock, 'period_net_movement': movements[product.id],
                         'unit_price': float(product.price), 'valuation_at_current_price': money(stock * product.price),
                         'stock_as_of': end or datetime.now(timezone.utc).date().isoformat()})
        return ['product_id', 'sku', 'name', 'category', 'stock', 'minimum_stock',
                'period_net_movement', 'unit_price', 'valuation_at_current_price', 'stock_as_of'], rows
    if kind == 'payments':
        rows = [{'transaction_id': payment.id, 'order_id': payment.order_id, 'customer_id': payment.user_id,
                 'method': payment.method, 'amount': float(payment.amount), 'status': payment.status,
                 'refund_status': payment.refund_status, 'created_at': iso(payment.created_at), 'simulated': True}
                for payment in dated(db.query(Payment), Payment.created_at, start, end).all()]
        return ['transaction_id', 'order_id', 'customer_id', 'method', 'amount', 'status',
                'refund_status', 'created_at', 'simulated'], rows
    if kind == 'comparisons':
        return ['id', 'product_id', 'product_name', 'our_price', 'source', 'price', 'currency',
                'difference', 'lowest_price', 'url', 'is_demo', 'created_at'], comparison_data(db, start, end)
    if kind == 'reviews':
        return ['word', 'count'], review_data(db, start, end)['keywords']
    raise HTTPException(404, 'Unknown report type.')


def csv_safe(value):
    if isinstance(value, str) and value[:1] in {'=', '+', '-', '@', '\t', '\r'}:
        return "'" + value
    return value


@router.get('/reports/{kind}')
def download_report(kind: str, format: Literal['csv', 'json'] = 'csv', start: str | None = None,
                    end: str | None = None, db: Session = Depends(get_db), admin=Depends(get_admin)):
    if kind not in REPORT_KINDS:
        raise HTTPException(404, 'Unknown report type.')
    columns, data = report_data(kind, db, start, end)
    rows = [{column: row[column] for column in columns} for row in data]
    created = datetime.now(timezone.utc)
    folder = Path(os.getenv('EXPORT_DIR', Path(__file__).resolve().parents[1] / 'exports')) / created.strftime('%Y-%m-%d')
    folder.mkdir(parents=True, exist_ok=True)
    name = f'shopintel-{kind}-{created.strftime("%Y%m%dT%H%M%S%fZ")}-{uuid4().hex[:8]}.{format}'
    path = folder / name
    if format == 'csv':
        with path.open('w', encoding='utf-8-sig', newline='') as stream:
            writer = csv.DictWriter(stream, fieldnames=columns)
            writer.writeheader()
            writer.writerows({key: csv_safe(value) for key, value in row.items()} for row in rows)
        media_type = 'text/csv'
    else:
        path.write_text(json.dumps({'report': kind, 'generated_at': created.isoformat(), 'start': start, 'end': end,
                                    'is_demo': True, 'rows': rows}, indent=2, ensure_ascii=False, allow_nan=False), encoding='utf-8')
        media_type = 'application/json'
    db.add(AuditLog(user_id=admin.id, action='export_report', details=f'{kind}; {format}; {len(rows)} rows'))
    db.commit()
    return FileResponse(path, media_type=media_type, filename=name)
