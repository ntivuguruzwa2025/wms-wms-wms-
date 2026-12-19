# Supabase Backend & Database Setup

This directory contains database migrations, RLS policies, seed data, and Edge Functions for running the Workers Management System (WMS) backend on Supabase PostgreSQL.

## Structure
- `migrations/`: SQL migration files matching the database schema.
- `functions/`: Supabase Edge Functions for secure server-side operations (password resets, automated audits).
- `seed.sql`: Initial seed data for users, locations, worker types, and sample workers.
- `config.toml`: Supabase local development configuration.
