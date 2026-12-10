# MedDial Standalone Admin Website

This folder (`admin-app/`) is a standalone Next.js application for the **MedDial Platform Admin Console**, designed to be deployed as a separate Vercel project (e.g. `admin.yourdomain.com`) sharing the same PostgreSQL database as the main customer website.

## Local Development
```bash
cd admin-app
npm install
npx prisma generate
npm run dev
```
Runs on [http://localhost:3001](http://localhost:3001).

## Deploying to Vercel (Separate Project)
1. In Vercel, click **Add New → Project** and select this same Git repository.
2. Under **Root Directory**, set it to `admin-app`.
3. Add these Environment Variables:
   - `DATABASE_URL` — Same hosted PostgreSQL URL as the main customer site
   - `AUTH_SECRET` — Strong 32+ character secret (`openssl rand -base64 32`)
   - `NEXTAUTH_URL` — `https://your-admin-domain.vercel.app`
4. Deploy. Build command runs `prisma generate && next build` automatically.
