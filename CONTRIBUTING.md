# Contributing to CommerceIQ

Thank you for your interest in contributing to **CommerceIQ**!

## Development Setup

1. **Backend**:
   ```powershell
   cd backend
   python -m pip install -r requirements.txt
   python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
   ```
2. **Frontend**:
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

## Verification Before Opening a Pull Request

- Run backend edge-case tests:
  ```powershell
  cd backend
  python test_discount_edge_cases.py
  ```
- Run full end-to-end backend tests:
  ```powershell
  cd backend
  python test_e2e.py
  ```
- Run frontend TypeScript check and production build:
  ```powershell
  cd frontend
  npm run build
  ```

## Guidelines

- Keep all secrets, local databases (`data/commerceiq.db`), and private uploads out of Git.
- Preserve all five research objectives and transparent analytical disclaimers.
- Document any new API endpoints or configuration options in `README.md` and `.env.example`.
