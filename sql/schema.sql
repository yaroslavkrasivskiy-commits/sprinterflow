-- Схема БД SprinterFlow для MySQL 8 (згенеровано з ORM-моделей app/models.py)
CREATE DATABASE IF NOT EXISTS sprinterflow CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE sprinterflow;

CREATE TABLE brokers (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	name VARCHAR(120) NOT NULL, 
	mc_number VARCHAR(20) NOT NULL, 
	contact_name VARCHAR(120), 
	email VARCHAR(120), 
	phone VARCHAR(30), 
	payment_terms_days INTEGER NOT NULL, 
	notes TEXT, 
	created_at DATETIME NOT NULL DEFAULT (now()), 
	PRIMARY KEY (id), 
	UNIQUE (mc_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE cities (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	name VARCHAR(80) NOT NULL, 
	state VARCHAR(2) NOT NULL, 
	lat FLOAT NOT NULL, 
	lon FLOAT NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE INDEX ix_cities_state ON cities (state);

CREATE TABLE vehicles (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	unit_number VARCHAR(20) NOT NULL, 
	model VARCHAR(80) NOT NULL, 
	cargo_length_in INTEGER NOT NULL, 
	cargo_width_in INTEGER NOT NULL, 
	cargo_height_in INTEGER NOT NULL, 
	max_payload_lb INTEGER NOT NULL, 
	is_active BOOL NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (unit_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE drivers (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	full_name VARCHAR(120) NOT NULL, 
	phone VARCHAR(30) NOT NULL, 
	email VARCHAR(120), 
	home_city_id INTEGER NOT NULL, 
	current_city_id INTEGER NOT NULL, 
	rate_per_mile NUMERIC(6, 2) NOT NULL, 
	status ENUM('available','on_trip','off_duty') NOT NULL, 
	vehicle_id INTEGER, 
	PRIMARY KEY (id), 
	FOREIGN KEY(home_city_id) REFERENCES cities (id), 
	FOREIGN KEY(current_city_id) REFERENCES cities (id), 
	FOREIGN KEY(vehicle_id) REFERENCES vehicles (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE users (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	email VARCHAR(120) NOT NULL, 
	full_name VARCHAR(120) NOT NULL, 
	password_hash VARCHAR(255) NOT NULL, 
	`role` ENUM('admin','dispatcher','driver') NOT NULL, 
	driver_id INTEGER, 
	is_active BOOL NOT NULL, 
	created_at DATETIME NOT NULL DEFAULT (now()), 
	PRIMARY KEY (id), 
	FOREIGN KEY(driver_id) REFERENCES drivers (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE UNIQUE INDEX ix_users_email ON users (email);

CREATE TABLE loads (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	reference VARCHAR(40) NOT NULL, 
	broker_id INTEGER NOT NULL, 
	source ENUM('DAT','Truckstop','email','phone') NOT NULL, 
	pickup_city_id INTEGER NOT NULL, 
	delivery_city_id INTEGER NOT NULL, 
	pickup_at DATETIME NOT NULL, 
	delivery_at DATETIME NOT NULL, 
	loaded_miles INTEGER NOT NULL, 
	weight_lb INTEGER NOT NULL, 
	pieces INTEGER NOT NULL, 
	length_in INTEGER NOT NULL, 
	width_in INTEGER NOT NULL, 
	height_in INTEGER NOT NULL, 
	broker_rate NUMERIC(10, 2) NOT NULL, 
	status ENUM('new','booked','cancelled','expired') NOT NULL, 
	notes TEXT, 
	created_by_id INTEGER NOT NULL, 
	created_at DATETIME NOT NULL DEFAULT (now()), 
	PRIMARY KEY (id), 
	FOREIGN KEY(broker_id) REFERENCES brokers (id), 
	FOREIGN KEY(pickup_city_id) REFERENCES cities (id), 
	FOREIGN KEY(delivery_city_id) REFERENCES cities (id), 
	FOREIGN KEY(created_by_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE trips (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	load_id INTEGER NOT NULL, 
	driver_id INTEGER NOT NULL, 
	vehicle_id INTEGER NOT NULL, 
	dispatcher_id INTEGER NOT NULL, 
	deadhead_miles INTEGER NOT NULL, 
	broker_rate NUMERIC(10, 2) NOT NULL, 
	driver_pay NUMERIC(10, 2) NOT NULL, 
	margin_amount NUMERIC(10, 2) NOT NULL, 
	margin_percent NUMERIC(5, 2) NOT NULL, 
	status ENUM('booked','dispatched','at_pickup','loaded','in_transit','delivered','pod_received','closed','cancelled') NOT NULL, 
	booked_at DATETIME NOT NULL DEFAULT (now()), 
	delivered_at DATETIME, 
	closed_at DATETIME, 
	PRIMARY KEY (id), 
	UNIQUE (load_id), 
	FOREIGN KEY(load_id) REFERENCES loads (id), 
	FOREIGN KEY(driver_id) REFERENCES drivers (id), 
	FOREIGN KEY(vehicle_id) REFERENCES vehicles (id), 
	FOREIGN KEY(dispatcher_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE documents (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	trip_id INTEGER NOT NULL, 
	doc_type ENUM('rate_con','bol','pod','photo','invoice') NOT NULL, 
	filename VARCHAR(255) NOT NULL, 
	stored_path VARCHAR(255) NOT NULL, 
	size_bytes INTEGER NOT NULL, 
	uploaded_by_id INTEGER NOT NULL, 
	uploaded_at DATETIME NOT NULL DEFAULT (now()), 
	PRIMARY KEY (id), 
	FOREIGN KEY(trip_id) REFERENCES trips (id), 
	FOREIGN KEY(uploaded_by_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE trip_status_history (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	trip_id INTEGER NOT NULL, 
	from_status VARCHAR(20), 
	to_status VARCHAR(20) NOT NULL, 
	changed_by_id INTEGER NOT NULL, 
	changed_at DATETIME NOT NULL DEFAULT (now()), 
	comment VARCHAR(255), 
	PRIMARY KEY (id), 
	FOREIGN KEY(trip_id) REFERENCES trips (id), 
	FOREIGN KEY(changed_by_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
