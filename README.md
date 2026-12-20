# Alaav

**A Night Shelter Coordination and Availability Platform**

Alaav is a shelter coordination platform designed to improve access to night shelters during extreme cold weather. It helps shelter coordinators manage bed availability, track people who could not be accommodated, and share shelter information with people searching for a safe place to stay.

The vision behind Alaav is simple: make shelter information accessible, improve coordination, and help ensure that people are not left without a safe place during freezing nights.


**Live Demo:** https://alaav.onrender.com/


## The Problem

During cold weather, people searching for night shelters often struggle to find accurate information about available beds. Shelter coordinators may also lack a centralized system to communicate availability, monitor capacity, and record people who could not be accommodated.

This information gap can delay access to shelter when it matters most.

Alaav aims to bridge this gap through a centralized coordination platform supported by simple messaging-based interactions.

## Key Features

- **Live Shelter Availability:** Monitor available beds and occupancy across registered shelters.
- **Shelter Coordination Dashboard:** View shelter statistics, capacity, availability, and operational activity.
- **Turnaway Tracking:** Record the number of people who could not be accommodated at a shelter.
- **Capacity Monitoring:** Identify shelters approaching full capacity and monitor availability changes.
- **Shelter Discovery:** Help people identify shelters with available beds based on their location.
- **Cold Wave Alerts:** Support alerts and acknowledgements during extreme cold weather.
- **Messaging-Based Interaction:** Demonstrate simple commands for shelter updates and shelter discovery through the current Telegram prototype.
- **SMS Integration (Planned):** Extend the messaging workflows to regular SMS so people can access shelter information without installing an application or requiring an internet connection.

## How It Works

### 1. Shelter Caretakers

Caretakers can report available beds, record turnaways, and check shelter status using simple text commands.

Example commands in the current Telegram prototype:

```text
FREE S12 12
TURNED S12 5
STATUS S12
```

### 2. People Seeking Shelter

People can request information about shelters in a particular location.

Example command:

```text
SHELTER DELHI
```

Alaav responds with relevant shelter information, including available beds and location details.

### 3. Coordinator Dashboard

Coordinators can monitor shelter availability, occupancy, turnaway records, capacity levels, activity updates, and cold wave alerts through a centralized dashboard.

## Current Prototype and Planned SMS Solution

The current prototype uses Telegram to demonstrate the messaging workflows for shelter caretakers and people seeking shelter. This allows the core functionality to be tested without depending on production SMS infrastructure.

The intended solution is SMS-based. The goal is to allow caretakers to report shelter availability and people to discover available shelters using ordinary text messages, without requiring a smartphone application or internet access.

Actual SMS deployment requires telecom permissions, DLT registration, and messaging provider configuration. These requirements are being considered as part of the planned production integration.

Telegram is therefore the prototype communication channel, while SMS is the intended real-world communication channel.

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
- Telegram Bot API for prototype messaging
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

Create a `.env` file in the project root and configure the required environment variables for the storage and messaging services you intend to use.

Keep all credentials private. Never commit your `.env` file to GitHub.

### Run Locally

Start the development server:

```bash
npm run dev
```

### Build

```bash
npm run build
```

## Development Status

Alaav currently includes a working coordinator dashboard, shelter availability management, turnaway tracking, and Telegram-based prototype messaging workflows.

The project is being developed towards a more accessible SMS-based shelter coordination system. Production SMS integration and persistent cloud storage require their respective provider configurations and permissions.

## Vision

Alaav aims to make night shelter coordination more accessible, responsive, and reliable.

By connecting shelter availability information with people who need it, the project seeks to reduce information gaps and help more people find warmth and safety during extreme cold weather.

**Alaav means warmth. Our goal is to make that warmth easier to find.**
