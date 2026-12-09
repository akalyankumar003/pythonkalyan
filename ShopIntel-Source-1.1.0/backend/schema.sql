-- ShopIntel SQLite schema. Startup creates tables automatically.

PRAGMA foreign_keys=ON;


CREATE TABLE categories (
	id INTEGER NOT NULL, 
	name VARCHAR(100) NOT NULL, 
	tax_rate FLOAT, 
	PRIMARY KEY (id), 
	UNIQUE (name)
)

;


CREATE TABLE coupons (
	id INTEGER NOT NULL, 
	code VARCHAR NOT NULL, 
	discount_percent FLOAT NOT NULL, 
	min_order FLOAT, 
	max_discount FLOAT, 
	active BOOLEAN, 
	PRIMARY KEY (id), 
	UNIQUE (code)
)

;


CREATE TABLE customers (
	id VARCHAR NOT NULL, 
	name VARCHAR(100) NOT NULL, 
	email VARCHAR(254) NOT NULL, 
	mobile VARCHAR(10) NOT NULL, 
	password_hash VARCHAR NOT NULL, 
	role VARCHAR NOT NULL, 
	status VARCHAR NOT NULL, 
	created_at DATETIME, 
	cart_coupon VARCHAR, 
	recent JSON, 
	password_changed BOOLEAN, 
	PRIMARY KEY (id)
)

;

CREATE UNIQUE INDEX ix_customers_email ON customers (email);


CREATE TABLE settings (
	"key" VARCHAR NOT NULL, 
	value JSON, 
	PRIMARY KEY ("key")
)

;


CREATE TABLE addresses (
	id INTEGER NOT NULL, 
	user_id VARCHAR NOT NULL, 
	name VARCHAR, 
	phone VARCHAR, 
	email VARCHAR, 
	house VARCHAR, 
	street VARCHAR, 
	city VARCHAR, 
	state VARCHAR, 
	pincode VARCHAR, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES customers (id)
)

;

CREATE INDEX ix_addresses_user_id ON addresses (user_id);


CREATE TABLE admins (
	user_id VARCHAR NOT NULL, 
	username VARCHAR NOT NULL, 
	PRIMARY KEY (user_id), 
	FOREIGN KEY(user_id) REFERENCES customers (id), 
	UNIQUE (username)
)

;


CREATE TABLE audit_logs (
	id INTEGER NOT NULL, 
	user_id VARCHAR, 
	action VARCHAR, 
	details VARCHAR, 
	created_at DATETIME, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES customers (id)
)

;


CREATE TABLE orders (
	id VARCHAR NOT NULL, 
	user_id VARCHAR NOT NULL, 
	subtotal FLOAT NOT NULL, 
	discount FLOAT, 
	tax FLOAT, 
	delivery FLOAT, 
	total FLOAT NOT NULL, 
	payment_method VARCHAR NOT NULL, 
	payment_status VARCHAR NOT NULL, 
	status VARCHAR, 
	address JSON, 
	created_at DATETIME, 
	idempotency_key VARCHAR, 
	PRIMARY KEY (id), 
	UNIQUE (user_id, idempotency_key), 
	FOREIGN KEY(user_id) REFERENCES customers (id)
)

;

CREATE INDEX ix_orders_status ON orders (status);

CREATE INDEX ix_orders_created_at ON orders (created_at);

CREATE INDEX ix_orders_user_id ON orders (user_id);


CREATE TABLE products (
	id INTEGER NOT NULL, 
	sku VARCHAR(40) NOT NULL, 
	name VARCHAR(180) NOT NULL, 
	brand VARCHAR(100), 
	category_id INTEGER NOT NULL, 
	description VARCHAR, 
	specifications JSON, 
	original_price FLOAT NOT NULL, 
	price FLOAT NOT NULL, 
	tax_rate FLOAT, 
	stock INTEGER NOT NULL, 
	min_stock INTEGER, 
	supplier VARCHAR(100), 
	image VARCHAR, 
	images JSON, 
	status VARCHAR, 
	created_at DATETIME, 
	updated_at DATETIME, 
	PRIMARY KEY (id), 
	CHECK (stock >= 0), 
	CHECK (price >= 0), 
	CHECK (original_price >= price), 
	FOREIGN KEY(category_id) REFERENCES categories (id)
)

;

CREATE INDEX ix_products_status ON products (status);

CREATE UNIQUE INDEX ix_products_sku ON products (sku);

CREATE INDEX ix_products_category_id ON products (category_id);

CREATE INDEX ix_products_name ON products (name);


CREATE TABLE cart_items (
	user_id VARCHAR NOT NULL, 
	product_id INTEGER NOT NULL, 
	quantity INTEGER NOT NULL, 
	PRIMARY KEY (user_id, product_id), 
	CHECK (quantity > 0), 
	FOREIGN KEY(user_id) REFERENCES customers (id), 
	FOREIGN KEY(product_id) REFERENCES products (id)
)

;


CREATE TABLE inventory_transactions (
	id INTEGER NOT NULL, 
	product_id INTEGER NOT NULL, 
	quantity INTEGER NOT NULL, 
	reason VARCHAR, 
	created_at DATETIME, 
	PRIMARY KEY (id), 
	FOREIGN KEY(product_id) REFERENCES products (id)
)

;

CREATE INDEX ix_inventory_transactions_product_id ON inventory_transactions (product_id);


CREATE TABLE order_items (
	id INTEGER NOT NULL, 
	order_id VARCHAR NOT NULL, 
	product_id INTEGER NOT NULL, 
	name VARCHAR NOT NULL, 
	category VARCHAR NOT NULL, 
	price FLOAT NOT NULL, 
	quantity INTEGER NOT NULL, 
	tax_rate FLOAT NOT NULL, 
	image VARCHAR, 
	PRIMARY KEY (id), 
	FOREIGN KEY(order_id) REFERENCES orders (id), 
	FOREIGN KEY(product_id) REFERENCES products (id)
)

;

CREATE INDEX ix_order_items_order_id ON order_items (order_id);


CREATE TABLE payments (
	id VARCHAR NOT NULL, 
	order_id VARCHAR NOT NULL, 
	user_id VARCHAR NOT NULL, 
	method VARCHAR NOT NULL, 
	amount FLOAT NOT NULL, 
	status VARCHAR NOT NULL, 
	refund_status VARCHAR, 
	created_at DATETIME, 
	PRIMARY KEY (id), 
	UNIQUE (order_id), 
	FOREIGN KEY(order_id) REFERENCES orders (id), 
	FOREIGN KEY(user_id) REFERENCES customers (id)
)

;

CREATE INDEX ix_payments_user_id ON payments (user_id);


CREATE TABLE price_history (
	id INTEGER NOT NULL, 
	product_id INTEGER, 
	price FLOAT, 
	source VARCHAR, 
	created_at DATETIME, 
	PRIMARY KEY (id), 
	FOREIGN KEY(product_id) REFERENCES products (id)
)

;

CREATE INDEX ix_price_history_product_id ON price_history (product_id);


CREATE TABLE product_images (
	id INTEGER NOT NULL, 
	product_id INTEGER NOT NULL, 
	url VARCHAR NOT NULL, 
	alt VARCHAR, 
	PRIMARY KEY (id), 
	FOREIGN KEY(product_id) REFERENCES products (id)
)

;

CREATE INDEX ix_product_images_product_id ON product_images (product_id);


CREATE TABLE reviews (
	id INTEGER NOT NULL, 
	product_id INTEGER NOT NULL, 
	user_id VARCHAR NOT NULL, 
	rating INTEGER NOT NULL, 
	text VARCHAR NOT NULL, 
	created_at DATETIME, 
	PRIMARY KEY (id), 
	UNIQUE (user_id, product_id), 
	CHECK (rating >= 1 AND rating <= 5), 
	FOREIGN KEY(product_id) REFERENCES products (id), 
	FOREIGN KEY(user_id) REFERENCES customers (id)
)

;

CREATE INDEX ix_reviews_product_id ON reviews (product_id);


CREATE TABLE scraped_products (
	id INTEGER NOT NULL, 
	product_id INTEGER, 
	name VARCHAR, 
	brand VARCHAR, 
	model VARCHAR, 
	description VARCHAR, 
	price FLOAT, 
	currency VARCHAR, 
	url VARCHAR, 
	source VARCHAR, 
	is_demo BOOLEAN, 
	created_at DATETIME, 
	PRIMARY KEY (id), 
	FOREIGN KEY(product_id) REFERENCES products (id)
)

;

CREATE INDEX ix_scraped_products_product_id ON scraped_products (product_id);


CREATE TABLE wishlists (
	user_id VARCHAR NOT NULL, 
	product_id INTEGER NOT NULL, 
	PRIMARY KEY (user_id, product_id), 
	FOREIGN KEY(user_id) REFERENCES customers (id), 
	FOREIGN KEY(product_id) REFERENCES products (id)
)

;