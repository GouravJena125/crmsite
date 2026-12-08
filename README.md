# CRM-Sales (`salesprototype`)

A sales pipeline and billing analytics CRM dashboard powered by Node.js, Express, and Vercel Blob storage, built to track sales performance, filter by salesperson and material group, manage workflow tasks, and persist live customizations.

**Live Demo:** [https://salesprototype-mauve.vercel.app](https://salesprototype-mauve.vercel.app)

---

## Features

- **Sales & Pipeline Analytics:** Interactive KPI summaries and charts parsed directly from `data/BillingLines.xlsx`.
- **Dynamic Filtering:** Filter metrics and tables by salesperson and material group.
- **Task & Workflow Management:** Track pipeline items and sales workflow tasks.
- **Live UI Customization:** Toggle sidebar tabs (such as Pipeline or Tasks) and adjust settings from the built-in Customize drawer with persistent state.
- **Excel Data Uploads:** Upload updated billing spreadsheets directly from the interface.
- **Serverless Persistence:** Uses Private Vercel Blob storage (`@vercel/blob`) so live configuration changes, workflow updates, and uploaded data persist across serverless invocations.

---

## Project Structure

```text
├── api/
│   └── index.js                 # Vercel serverless entrypoint
├── backend/
│   ├── config.json              # Default dashboard and sidebar configuration
│   ├── server.js                # Express app setup and static file serving
│   ├── routes/
│   │   └── api.js               # REST API endpoints (/api/filters, /api/config, etc.)
│   └── services/
│       ├── auth.js              # Optional password authentication
│       ├── configStore.js       # Configuration persistence logic
│       ├── excelParser.js       # BillingLines.xlsx parser
│       ├── kpiEngine.js         # KPI and chart aggregation engine
│       ├── storage.js           # Local filesystem & Vercel Blob storage adapter
│       └── workflowStore.js     # Workflow and task persistence
├── data/
│   └── BillingLines.xlsx        # Default billing dataset
├── public/
│   ├── index.html               # Main frontend entry
│   ├── styles.css               # Application styles
│   └── js/                      # Client-side state, API, rendering, and customize drawer
├── index.js                     # Local development entrypoint
├── package.json
└── vercel.json                  # Vercel function bundling and rewrite rules
