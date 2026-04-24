# Blockchain Voting System

A simple blockchain-based voting system built with Node.js, Express, and SQLite.

## Features

- Secure voter registration with hashed passwords
- Admin approval workflow to prevent fake accounts
- Election phase control: registration, voting, finished
- Immutable blockchain-style vote ledger
- Smart-contract-style voting rules and validation
- Audit log tracking for every major action
- UI designed for high voter engagement and clarity
- Security headers included for safer deployment

## Setup

1. Open a terminal in the project folder.
2. Install dependencies:

```bash
npm install
```

3. Start the server:

```bash
npm start
```

4. Open the browser at `http://localhost:3000`

5. Use the admin secret to manage phases, approve voters, and deploy the contract.
   - Default admin secret: `admin1234`
   - Set `ADMIN_SECRET` environment variable to override.

## API Endpoints

- `GET /api/candidates` - List candidates
- `GET /api/voters?adminSecret=...` - List registered voters with verification and approval status
- `POST /api/voter` - Register a voter with `name`, `password`, `email`, `phone`, and `nationalId`
- `POST /api/voter/resend-verification` - Resend email and SMS verification tokens
- `POST /api/voter/verify-email` - Verify voter email with token
- `POST /api/voter/verify-phone` - Verify voter phone with OTP
- `POST /api/login` - Authenticate a voter and receive a token
- `GET /api/me` - Get current voter information from token
- `POST /api/candidate` - Register a candidate (admin secret required)
- `POST /api/voter/approve` - Approve a registered voter and verify identity (admin secret required)
- `GET /api/phase` - Get current election phase
- `POST /api/phase` - Set election phase (`registration`, `voting`, `finished`) with admin secret
- `GET /api/contract` - Get latest voting contract status
- `POST /api/contract/deploy` - Deploy the voting contract with admin secret
- `GET /api/admin/overview?adminSecret=...` - Get admin dashboard counts
- `GET /api/audit?adminSecret=...` - View audit log records
- `POST /api/vote` - Cast a vote with candidate ID and auth token
- `GET /api/results` - Get election results
- `GET /api/chain` - View the full blockchain ledger
- `GET /api/validate` - Validate blockchain integrity

## Environment Variables

- `ADMIN_SECRET` - Admin secret for election control and approval
- `APP_URL` - Public server URL used to build email verification links
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` - Optional SMTP settings for sending email verification
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` - Optional Twilio settings for SMS verification

## Notes

- This implementation uses SQLite for a free, local database.
- The blockchain is a private chain inside the application for secure record-keeping.
- Voter accounts must verify email and phone, and then be approved by an admin.
- Votes are protected by phase validation, contract rules, and one-vote-per-account enforcement.
- Audit logs provide event-level transparency for every election action.
