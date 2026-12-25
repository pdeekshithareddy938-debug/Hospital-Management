# MICRO360 – 360° Smart Hospital Management System

Completely independent 3D Smart Hospital Management platform built with **React + TypeScript + Vite + Tailwind CSS + React Three Fiber + Framer Motion**, **Node.js + Express + Socket.IO**, and **PostgreSQL + Prisma ORM** consolidated into **11 Main Portals** covering all hospital departments & roles.

## Quick Start

1. Configure `backend/.env` and `frontend/.env` from their `.env.example` files.
2. Push schema and seed all 19 portals:
   ```bash
   npm run db:generate
   npm run db:push
   npm run db:seed
   ```
3. Run backend (`5055`) and frontend (`5180`):
   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```
4. Open **http://localhost:5180/**
