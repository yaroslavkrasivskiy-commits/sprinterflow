-- Схема БД SprinterFlow для MySQL 8 (згенеровано з server/src/schema.js)
CREATE DATABASE IF NOT EXISTS sprinterflow CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE sprinterflow;

create table `cities` (`id` int unsigned not null auto_increment primary key, `name` varchar(80) not null, `state` varchar(2) not null, `lat` double not null, `lon` double not null);
alter table `cities` add index `cities_state_index`(`state`);

create table `brokers` (`id` int unsigned not null auto_increment primary key, `name` varchar(120) not null, `mc_number` varchar(20) not null, `contact_name` varchar(120), `email` varchar(120), `phone` varchar(30), `payment_terms_days` int not null default '30', `notes` text, `created_at` timestamp default CURRENT_TIMESTAMP);
alter table `brokers` add unique `brokers_mc_number_unique`(`mc_number`);

create table `vehicles` (`id` int unsigned not null auto_increment primary key, `unit_number` varchar(20) not null, `model` varchar(80) not null, `cargo_length_in` int not null, `cargo_width_in` int not null, `cargo_height_in` int not null, `max_payload_lb` int not null, `is_active` boolean not null default '1');
alter table `vehicles` add unique `vehicles_unit_number_unique`(`unit_number`);

create table `drivers` (`id` int unsigned not null auto_increment primary key, `full_name` varchar(120) not null, `phone` varchar(30) not null, `email` varchar(120), `home_city_id` int unsigned not null, `current_city_id` int unsigned not null, `rate_per_mile` decimal(6, 2) not null, `status` enum('available', 'on_trip', 'off_duty') not null default 'available', `vehicle_id` int unsigned);
alter table `drivers` add constraint `drivers_home_city_id_foreign` foreign key (`home_city_id`) references `cities` (`id`);
alter table `drivers` add constraint `drivers_current_city_id_foreign` foreign key (`current_city_id`) references `cities` (`id`);
alter table `drivers` add constraint `drivers_vehicle_id_foreign` foreign key (`vehicle_id`) references `vehicles` (`id`);
alter table `drivers` add unique `drivers_vehicle_id_unique`(`vehicle_id`);

create table `users` (`id` int unsigned not null auto_increment primary key, `email` varchar(120) not null, `full_name` varchar(120) not null, `password_hash` varchar(255) not null, `role` enum('admin', 'dispatcher', 'driver') not null, `driver_id` int unsigned, `is_active` boolean not null default '1', `created_at` timestamp default CURRENT_TIMESTAMP);
alter table `users` add unique `users_email_unique`(`email`);
alter table `users` add constraint `users_driver_id_foreign` foreign key (`driver_id`) references `drivers` (`id`);

create table `loads` (`id` int unsigned not null auto_increment primary key, `reference` varchar(40) not null, `broker_id` int unsigned not null, `source` enum('DAT', 'Truckstop', 'email', 'phone') not null default 'DAT', `pickup_city_id` int unsigned not null, `delivery_city_id` int unsigned not null, `pickup_at` datetime not null, `delivery_at` datetime not null, `loaded_miles` int not null, `weight_lb` int not null, `pieces` int not null default '1', `length_in` int not null default '48', `width_in` int not null default '40', `height_in` int not null default '48', `broker_rate` decimal(10, 2) not null, `status` enum('new', 'booked', 'cancelled', 'expired') not null default 'new', `notes` text, `created_by_id` int unsigned not null, `created_at` datetime not null);
alter table `loads` add constraint `loads_broker_id_foreign` foreign key (`broker_id`) references `brokers` (`id`);
alter table `loads` add constraint `loads_pickup_city_id_foreign` foreign key (`pickup_city_id`) references `cities` (`id`);
alter table `loads` add constraint `loads_delivery_city_id_foreign` foreign key (`delivery_city_id`) references `cities` (`id`);
alter table `loads` add constraint `loads_created_by_id_foreign` foreign key (`created_by_id`) references `users` (`id`);

create table `trips` (`id` int unsigned not null auto_increment primary key, `load_id` int unsigned not null, `driver_id` int unsigned not null, `vehicle_id` int unsigned not null, `dispatcher_id` int unsigned not null, `deadhead_miles` int not null, `broker_rate` decimal(10, 2) not null, `driver_pay` decimal(10, 2) not null, `margin_amount` decimal(10, 2) not null, `margin_percent` decimal(5, 2) not null, `status` enum('booked', 'dispatched', 'at_pickup', 'loaded', 'in_transit', 'delivered', 'pod_received', 'closed', 'cancelled') not null default 'booked', `booked_at` datetime not null, `delivered_at` datetime, `closed_at` datetime);
alter table `trips` add unique `trips_load_id_unique`(`load_id`);
alter table `trips` add constraint `trips_load_id_foreign` foreign key (`load_id`) references `loads` (`id`);
alter table `trips` add constraint `trips_driver_id_foreign` foreign key (`driver_id`) references `drivers` (`id`);
alter table `trips` add constraint `trips_vehicle_id_foreign` foreign key (`vehicle_id`) references `vehicles` (`id`);
alter table `trips` add constraint `trips_dispatcher_id_foreign` foreign key (`dispatcher_id`) references `users` (`id`);

create table `trip_status_history` (`id` int unsigned not null auto_increment primary key, `trip_id` int unsigned not null, `from_status` varchar(20), `to_status` varchar(20) not null, `changed_by_id` int unsigned not null, `changed_at` datetime not null, `comment` varchar(255));
alter table `trip_status_history` add constraint `trip_status_history_trip_id_foreign` foreign key (`trip_id`) references `trips` (`id`) on delete CASCADE;
alter table `trip_status_history` add constraint `trip_status_history_changed_by_id_foreign` foreign key (`changed_by_id`) references `users` (`id`);

create table `documents` (`id` int unsigned not null auto_increment primary key, `trip_id` int unsigned not null, `doc_type` enum('rate_con', 'bol', 'pod', 'photo', 'invoice') not null, `filename` varchar(255) not null, `stored_path` varchar(255) not null, `size_bytes` int not null, `uploaded_by_id` int unsigned not null, `uploaded_at` datetime not null);
alter table `documents` add constraint `documents_trip_id_foreign` foreign key (`trip_id`) references `trips` (`id`) on delete CASCADE;
alter table `documents` add constraint `documents_uploaded_by_id_foreign` foreign key (`uploaded_by_id`) references `users` (`id`);
