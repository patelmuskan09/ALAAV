# Alaav

**A Night Shelter Coordination and Availability Platform**

Alaav is a shelter coordination platform designed to improve access to night shelters during cold weather. It helps shelter coordinators manage bed availability, track people who could not be accommodated, and share real-time shelter information with people seeking a safe place to stay.

The goal is simple: make shelter information more accessible and help coordinators respond more effectively when people need warmth and safety.

## The Problem

During cold nights, people searching for shelter often struggle to find accurate information about available beds. At the same time, shelter coordinators may lack a centralized way to communicate availability, record turnaways, and monitor capacity across multiple shelters.

Alaav aims to bridge this gap through a centralized coordination platform and a simple messaging-based interface.

## Key Features

- **Live Shelter Availability:** Monitor available beds and occupancy across registered shelters.
- **Telegram-Based Updates:** Allow shelter caretakers to update availability using simple text commands.
- **Shelter Discovery:** Help people find shelters with available beds through location-based queries.
- **Turnaway Tracking:** Record the number of people who could not be accommodated.
- **Capacity Monitoring:** Identify shelters approaching full capacity.
- **Coordinator Dashboard:** View shelter statistics, availability, activity timelines, and operational updates.
- **Cold Wave Alerts:** Support alerts and acknowledgements during extreme cold weather.
- **Real-Time Synchronization:** Keep dashboard information updated as new shelter reports arrive.

## How It Works

### For Shelter Caretakers

Caretakers can send simple Telegram messages to report shelter availability and turnaways.

Example commands:

```text
FREE S12 12
TURNED S12 5
STATUS S12
```

### For People Seeking Shelter

People can send a shelter search request through Telegram.

Example:

```text
SHELTER DELHI
```

Alaav responds with relevant shelter information, including available beds and location details.

## Technology Stack

**Frontend**
- React
- TypeScript
- Vite
- Tailwind CSS

**Backend**
- Node.js
- Express
- TypeScript

**Cloud and Infrastructure**
- AWS DynamoDB integration
- AWS-oriented infrastructure design
- Telegram Bot API
- Cloudflare Tunnel for local testing

## Project Structure

```text
ALAAV/
├── src/
│   ├── components/
│   ├── pages/
│   └── ...
├── server/
│   └── store.ts
├── server.ts
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## Getting Started

### Prerequisites

- Node.js
- npm

### Installation

Clone the repository:

```bash
git clone https://github.com/patelmuskan09/ALAAV.git
cd ALAAV
```

Install dependencies:

```bash
npm install
```

### Environment Configuration

Create a `.env` file in the project root and configure the required environment variables for your chosen storage and messaging setup.

Keep credentials private. Never commit your `.env` file.

### Run Locally

Start the development server:

```bash
npm run dev
```

### Build

```bash
npm run build
```

## Current Development Status

Alaav includes a working coordinator dashboard and Telegram-based caretaker and shelter-seeker workflows. The project is being developed with a focus on reliable shelter availability updates, turnaway tracking, and cold-weather coordination.

## Vision

Alaav aims to make night shelter coordination more accessible, responsive, and reliable so that people searching for warmth and safety can find the help they need.

**Built with the intention of making every available shelter count.**
