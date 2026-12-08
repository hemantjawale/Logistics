# JSHS Logistics Platform

## Overview
JSHS Logistics is a state-of-the-art, AI-powered logistics management platform designed to streamline shipment operations for Managers, Drivers, and Customers. It features real-time tracking, AI-driven categorization, automated document generation, and a seamless onboarding process for fleet assets.

## Key Features

### 🚛 **Fleet Management**
- **Vehicle Onboarding**: comprehensive forms to onboard various vehicle types (Trucks, Vans, Bikes) with detailed specifications.
- **Driver Onboarding**: Full driver profile management including license validation, experience, and performance tracking.
- **Asset Health Monitoring**: Integration with vehicle health APIs to monitor fleet conditions.

### 📦 **Shipment Operations**
- **Smart Shipment Creation**: 
  - **AI Categorization**: Upload goods images and let our AI automatically categorize them (e.g., Kirana, Pharma, Electronics).
  - **Auto-Pricing**: Real-time cost estimation based on distance, weight, and delivery type.
- **Consignee Updates**: On-demand ability for customers update recipient details (Name/Contact) even after shipment creation.
- **Lifecycle Management**: End-to-end status tracking from `CREATED` to `DELIVERED` with audit trails.

### 📍 **Real-Time Tracking & IoT**
- **Live Location**: Interactive maps showing real-time vehicle location.
- **Predictive ETA**: AI-powered ETA calculations considering traffic and weather.
- **IoT Integration**: Monitoring of critical parameters like temperature and humidity for sensitive cargo.

### 📄 **Automated Documentation**
- **Auto-Generated Documents**: Instantly generate Manifests, Invoices, and Proof of Delivery (POD) in PDF format.
- **Digital Signatures**: E-sign capabilities for Drivers and Consignees.
- **Secure Access**: Role-based access control for sensitive documents.

### 💳 **Financials**
- **Razorpay Integration**: Seamless payment processing for shipments (Pay Now / Pay Later).
- **Driver Payouts**: Automated calculation of driver earnings and payout status tracking.

## Technology Stack
- **Frontend**: React, TypeScript, Tailwind CSS, Leaflet Maps, Framer Motion.
- **Backend**: Node.js, Express, MongoDB, Mongoose.
- **Services**: Razorpay (Payments), Gemini AI (Categorization), PDFKit (Documents).

## Getting Started

### Prerequisites
- Node.js (v18+)
- MongoDB (Local or Atlas)
- NPM or Yarn

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/your-repo/jshs-logistics.git
   cd jshs-logistics
   ```

2. **Install Dependencies**
   ```bash
   # Root directory (if workspaces are configured) or individually:
   cd frontend && npm install
   cd ../backend && npm install
   ```

3. **Environment Setup**
   - Create `.env` in `backend/`:
     ```env
     PORT=4000
     MONGO_URI=mongodb://localhost:27017/bharti
     JWT_SECRET=your_jwt_secret
     RAZORPAY_KEY_ID=your_key
     RAZORPAY_KEY_SECRET=your_secret
     ...
     ```
   - Create `.env` in `frontend/`:
     ```env
     VITE_API_URL=http://localhost:4000/api
     VITE_RAZORPAY_KEY_ID=your_key
     ...
     ```

4. **Run the Application**
   ```bash
   # In backend directory
   npm run dev
   
   # In frontend directory
   npm run dev
   ```

## User Roles & Access

- **Manager** (`http://localhost:5173/login?app=manager`): Full administrative access to Approvals, Fleet, Shipments, Partner Connections, Analytics, and Financials.
- **Driver** (`http://localhost:5173/login?app=driver`): Access to assigned shipments, pickup/start/delivery actions, live GPS tracking, and earnings.
- **Customer / Exporter** (`http://localhost:5173/login` or `/register`): Create domestic or export shipments, connect Freight Forwarders / Customs Brokers / Transporters, broadcast RFQs, track active orders, and view Digital Passports.

---

## Step-by-Step End-to-End Flow (How to Test the App)

Follow this example walkthrough to test the complete **One Shipment, One Digital Platform** lifecycle from order creation to delivery:

### Step 0: Start Backend & Frontend
1. **Backend**:
   ```bash
   cd backend
   npm run dev
   ```
   Wait for:
   - `[ECOSYSTEM] Verified logistics partner directory seeded.`
   - `Backend listening on http://localhost:4000`
2. **Frontend**:
   ```bash
   cd frontend
   npm run dev
   ```
   Open `http://localhost:5173` in your browser.

---

### Step 1: Exporter / Customer Creates a New Order & Connects Partners
1. Open **`http://localhost:5173/register`** (or `/login`) and create/sign in as a **Customer / Exporter** (e.g., `exporter@example.com`).
2. Go to **Book New** (`/app/create-shipment`).
3. **Step 1 — Route & Mode**:
   - **Transport Mode**: Select `ROAD` (or `SEA` / `RAIL` for multimodal).
   - **Business Type**: Select `B2B`.
   - **Origin**: Search and pick e.g. `Pune, Maharashtra`.
   - **Destination**: Search and pick e.g. `JNPT, Navi Mumbai`.
   - Click **Next**.
4. **Step 2 — Cargo, Consignee & Partner Connection**:
   - **Category**: e.g. `DAWAI` or `ELECTRONICS`.
   - **Weight**: e.g. `500` kg, **Dimensions**: e.g. `120x80x100`.
   - **Consignee Name**: e.g. `Global Imports LLC`.
   - **Consignee Phone**: 10-digit Indian mobile starting with 6-9 (e.g. `9876543210`).
   - **Connect Logistics Partners (One Shipment, One Platform)**:
     - Switch Trade Type to **Export** (optional) and fill **Incoterms** (`FOB`), **HS Code** (`3004.90`), **Destination Country** (`UAE`).
     - Select a **Freight Forwarder** (e.g. *BlueWave Global Forwarding*).
     - Select a **Customs Broker (CHA)** (e.g. *ClearPort Customs & CHA*).
     - Select a **Transporter** (e.g. *SwiftHaul Roadways*).
     - Optionally check **"Also broadcast an open RFQ to the Partner Marketplace"**.
   - **Payment Option**: Choose **Pay Later (invoice / offline)** for instant creation without Razorpay checkout (or **Pay Now** to test Razorpay).
   - Click **Confirm & Proceed**.
   - Result: Order is created with status `CREATED` and `approvalStatus: PENDING_APPROVAL`, and all selected partners are linked to the shipment.

---

### Step 2: Manager Reviews & Approves the Order
1. Open a new incognito/browser window and go to **`http://localhost:5173/login?app=manager`**.
   - Seeded Manager credentials: `manager@jshs.app` / `jshs2024`
2. In the sidebar, open **Operations → Approvals** (`/app/approvals`).
3. Select the pending shipment from the left list and review the route, cargo, and pricing details.
4. Click **Approve Shipment**.
   - Result: `approvalStatus` becomes `APPROVED` and you are automatically redirected to the shipment's detail page (`/app/shipment/:id`).

---

### Step 3: Manager Assigns Driver & Vehicle (and Manages Partners)
*(Make sure you have at least 1 approved Driver and 1 available Vehicle under **Asset Onboarding** or **Fleet / Drivers**.)*
1. On `/app/shipment/:id`, click the **Settings (Gear)** icon next to the shipment Reference ID to open the **Manage Shipment** modal.
2. Under **Assign Driver & Vehicle**:
   - Select an approved **Driver** (e.g. *Suresh Kumar*).
   - Select an available **Vehicle** (e.g. *MH-12-TR-1001*).
   - Click **Assign**.
   - Result: Shipment status moves to `ASSIGNED`, the driver is notified, and the driver is automatically added to the shipment's **Connected Partners** & **Digital Passport**.
3. **Optional — Explore the Connected Ecosystem**:
   - Use the **One Shipment Hub** bar at the top of `/app/shipment/:id` to open:
     - **Digital Passport** (`/app/passport/:id`): Unified view of stakeholders, journey legs, documents, and QR verification.
     - **Collaboration Room** (`/app/collaboration/:id`): Real-time chat, tasks, and document approvals across Exporter, Forwarder, Broker, and Manager.
     - **Multimodal Journey** (`/app/journey/:id`): Add Road/Rail/Sea/Air legs and test cascading delay propagation.
     - **Custody Handovers** (`/app/handovers/:id`): Transfer physical custody between partners.
   - Use the **Connected Partners** card on the right to attach additional Freight Forwarders, Customs Brokers, or Warehouse Operators at any time.

---

### Step 4: Driver Accepts, Picks Up, Starts Journey & Delivers
1. Open **`http://localhost:5173/login?app=driver`** (or register a new driver at `/register?app=driver` and approve them as Manager under **Drivers**).
2. Open **My History / Shipments** (`/app/shipments`) and click the assigned shipment (`/app/shipment/:id`) — or open **Drive Mode** (`/app/driver`).
3. Execute the delivery lifecycle in order (no OTP required):
   1. **Accept**: Click **Accept** to confirm the assignment.
   2. **Mark Picked Up**: Click **Mark Picked Up** once cargo is loaded (`status` → `PICKED_UP`).
   3. **Start Journey**: Click **Start Journey** to begin transit (`status` → `IN_TRANSIT`).
   4. **Live Simulation / GPS** *(Optional)*: Manager can click **Simulate** on `/app/shipment/:id` to watch the vehicle move along the route on the live map.
   5. **Complete Delivery**: Click **Complete Delivery** when arriving at destination (`status` → `DELIVERED`).
   - Result: Shipment is marked `DELIVERED`, driver earnings are credited, and the **Digital Passport** & **Customer Invoices** reflect completion.

---

## Contributing
1. Fork the repository.
2. Create your feature branch (`git checkout -b feature/AmazingFeature`).
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`).
4. Push to the branch (`git push origin feature/AmazingFeature`).
5. Open a Pull Request.

---
**Hacknova 26 - Team JSHS**

## Current collaboration increment

See [implementation progress](IMPLEMENTATION-PROGRESS.md) for authenticated cargo handovers, task prerequisites, API changes, tested flows and the remaining document backlog. Run `npm test`, `npm -w backend run test:integration`, and `npm -w frontend run build`. Integration tests use a disposable database and disable outbound messages/payments. Handovers require a transaction-capable MongoDB deployment.
