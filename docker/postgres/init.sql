-- Separate database for e2e tests: tests empty tables and must never touch the development one.
CREATE DATABASE hospital_chat_test OWNER hospital_chat;
