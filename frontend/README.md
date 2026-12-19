# Secret Santa, Sorted 🎄

A modern, responsive React + Vite frontend for organizing cross-city Christmas Secret Santa gift exchanges—featuring private wishlists, smart restricted-pair matching, zero-spoiler gift reveals, and dropout-safe rematching.

Architected with an isolated API abstraction layer so backend engineers can plug in **AWS Amplify**, **Amazon Cognito**, **AWS Lambda**, and **Amazon DynamoDB** without rewriting UI components.

---

## Features

- **Landing Experience**: Festive Forest Green, Warm Cream, Christmas Red, and Gold SaaS design with animated gift cards and responsive layout.
- **Create & Join Exchanges**: Generate unique shareable invitation codes (`SANTA-XXXX`), set INR (`₹`) gift budgets, prevent duplicate joins, and copy invite codes in one click.
- **Exchange Dashboard**: Live participant roster, wishlist readiness indicators, restricted-pairs management, and organizer-only draw triggers.
- **Private Wishlists**: Add, edit, and delete gift ideas with descriptions, INR price estimates, budget warnings, and optional product URLs.
- **Secret Santa Reveal**: Animated gift box unwrapping that reveals only the current user's assigned recipient, their wishlist, and the exchange budget—with an instant hide/reveal toggle.
- **Organizer Management & Dropout Safety**: Remove participants, configure restricted pairs, and regenerate assignments with mandatory confirmation warnings whenever previous draws may have been viewed.
- **Randomized Backtracking Matching Engine**: Guarantees no self-matches, honors all restricted pairs, enforces exact one-to-one gifting, and fails gracefully when constraints have no valid solution.

---

## Tech Stack

- **Frontend**: React 18, Vite 6, React Router DOM 7, CSS3, Lucide React
- **State & Persistence (Prototype)**: React Context + `localStorage` mock services
- **Planned Cloud Stack**: AWS Amplify (hosting), Amazon Cognito (auth), API Gateway + AWS Lambda (matching & API), Amazon DynamoDB (persistence)

---

## Project Structure

```text
src/
  components/
    Navbar.jsx
    Footer.jsx
    GiftCard.jsx
    ParticipantCard.jsx
    ProtectedRoute.jsx
  pages/
    Home.jsx
    CreateExchange.jsx
    JoinExchange.jsx
    Login.jsx
    Dashboard.jsx
    Wishlist.jsx
    Reveal.jsx
    OrganizerManagement.jsx
  services/
    api.js
    authService.js
    exchangeService.js
    matchingService.js
    wishlistService.js
  context/
    AuthContext.jsx
  utils/
    validation.js
  App.jsx
  main.jsx
  index.css
```

---

## Setup Instructions

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Start the development server**

   ```bash
   npm run dev
   ```

3. **Build for production**

   ```bash
   npm run build
   npm run preview
   ```

---

## Quick Demo Accounts

On the `/login` page, you can either sign in with your own created/joined exchange or launch one of two pre-seeded exchanges:

- **Organizer View (`XMAS26`)**: Sign in as `ananya@example.com` — 5 cross-city participants and 1 restricted pair ready to run the draw.
- **Participant View (`DEMO26`)**: Sign in as `sara@example.com` — pre-drawn exchange to test the wishlist and animated Secret Santa Reveal right away.

---

## AWS Integration Guide

All network and persistence calls flow through `src/services/api.js`.

To switch from the `localStorage` prototype to AWS:

1. Copy `.env.example` to `.env`:
   ```bash
   VITE_USE_MOCK_API=false
   VITE_API_BASE_URL=https://<api-id>.execute-api.<region>.amazonaws.com/prod
   ```
2. Update `getAuthToken()` in `src/services/authService.js` to return the Cognito JWT via AWS Amplify (`fetchAuthSession`).
3. Move the logic in `src/services/matchingService.js` into an AWS Lambda function so assignments are computed server-side and stored privately in DynamoDB—never returned in bulk to the browser.
