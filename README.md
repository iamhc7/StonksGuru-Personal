# Stonksguru-ID6885
NUS Orbital 2026 - Milestone 1
Proposed Level of Achievement:
Project Gemini

Motivation:
The financial market is a powerful tool for wealth generation, yet it remains incredibly intimidating for beginners. High-stakes live environments discourage newcomers from learning through practical trial and error, as simple mistakes cost real capital.

Current financial platforms fall into two main traps:

Overwhelming UI & Information Overload: Platforms like Yahoo Finance or professional brokerage setups are saturated with dense technical indicators, complex tables, and ads that overwhelm novice users.

High Barriers to Entry & Lack of Safe Automation: Virtual trading accounts often require lengthy registration or brokerage ties. Furthermore, there is no beginner-friendly sandbox where users can learn the fundamentals of automated or quantitative trading without writing complex code.

StonksGuru provides a friction-free, beautiful sandbox environment that simplifies technical analysis and introduces algorithmic principles safely and intuitively.

User Stories:
1. As a beginner trader I want to search for real stock tickers (e.g., TSLA), so that I can view accurate, live, up-to-date market prices safely.
2. As a active learner I want to plot indicators like Moving Averages, RSI, and MACD, so that I can understand momentum and price trends visually without UI clutter.
3. As a local investor I want to compare my stock baskets against the S&P 500 and the STI, so that I can evaluate how my stock picks perform against both global and local Singapore benchmarks.
4. As a automated trading novice I want to set simple, automated execution rules (e.g., "Buy if RSI < 30"), so that I can learn the foundational mechanics of algorithmic trading in a safe environment.
Scope of Project:
Live Price & Advanced Analytics Engine: A fast ticker lookup system powered by live data streams that natively plots core technical indicators: Simple Moving Averages (SMA), Relative Strength Index (RSI), and MACD.

Dual-Market Index Benchmarking: Portfolio infrastructure that tracks user stock baskets against the S&P 500 (US) and the STI (Singapore) to measure relative performance.

Automated Strategy Sandbox (Algorithmic Roadmap): A rules-engine framework where users can define mathematical parameters to automatically trigger simulated buy/sell orders via backend cron tasks.

Persistent Cloud Architecture: A cloud-hosted system keeping user profiles, watchlists, virtual balances, and custom automated strategies universally synchronized across devices.

Features to be completed by the mid of June:
1. Provision, configure, and connect our managed cloud database instance (Supabase/Neon Cloud Postgres).

2. Design database schemas to map user profiles, transactions, and baseline historical records for the S&P 500 and STI indexes.

3. Establish backend integration pipelines to call Alpha Vantage historical data and display basic SMA lines.

Features to be completed by the mid of July:
1. Build dynamic multi-pane frontend charts overlaying stock prices with standalone momentum panels (RSI and MACD).

2. Develop the core server-side rules engine to evaluate active user strategy parameters and trigger automated mock execution.

3. Implement comparative analytics dashboards graphing a user's algorithmic basket returns directly side-by-side with the S&P 500 and STI index curves.

Tech Stack
Frontend: React (Vite) styled with sleek modern CSS + Chart.js or Recharts for plotting live asset prices and indicator lines.

Backend: Node.js + Express REST API managing the trading rules engine, portfolio calculations, and cron tasks.

Database: Supabase / Neon (Cloud PostgreSQL) for relational, secure, and persistent cross-team data storage.

External API: Alpha Vantage API integration for live market price retrieval and technical indicator data payloads.

System Flow Architecture
The application utilizes a decoupled Client-Server cloud model. The React frontend interacts with our local Express backend API, which securely orchestrates communication between our cloud database cluster and the external Alpha Vantage financial infrastructure.
