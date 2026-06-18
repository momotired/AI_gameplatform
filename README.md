# GameForge AI

GameForge AI is an AI Native interactive game platform MVP inspired by Astrocade-style creation flows.

Current version only implements the platform frontend and backend foundation. AI game generation, async jobs, game package generation, and iframe game runtime will be implemented in later milestones.

## Current Milestone Scope

- User registration, login, logout, and persisted session state
- Published game listing on the home page
- Game detail and play placeholder page
- Create page placeholder
- My Games page
- Publish and unpublish game actions
- `playCount` tracking for published games
- Prisma models and SQLite database
- Demo seed data
- Basic Tailwind UI components

## Not Implemented Yet

- AI game generation
- Async task queue
- Generation progress page
- Game code generation
- File upload or object storage
- WebSocket or SSE
- Comments, likes, rankings, payments
- Complex game editor
- Real iframe or canvas game runtime

## Tech Stack

- Next.js App Router
- TypeScript
- Tailwind CSS
- Prisma
- SQLite
- bcryptjs
- httpOnly cookie session

## Local Setup

```bash
npm install
npx prisma migrate dev
npm run seed
npm run dev
```

Open `http://localhost:7300`.

The default frontend development port is `7300`:

```bash
npm run dev
```

## Database

SQLite is configured through Prisma in `prisma/schema.prisma`.

The default local database URL is:

```text
DATABASE_URL="file:./dev.db"
```

Copy the local environment template before running the app:

```bash
cp .env.example .env
```

Environment variables:

```text
DATABASE_URL="file:./dev.db"
SESSION_SECRET="development-session-secret-change-me"
OPENAI_BASE_URL="https://api.openai.com/v1"
OPENAI_API_KEY=""
```

`OPENAI_BASE_URL` and `OPENAI_API_KEY` are reserved for the next milestone. They follow the OpenAI-compatible provider format: configure a base URL plus API key. The current milestone does not call AI APIs yet.

Run migrations with:

```bash
npx prisma migrate dev
```

Seed demo data with:

```bash
npm run seed
```

## Seed Account

```text
email: demo@example.com
password: 123456
nickname: Demo Creator
```

Seed games:

- `Space Dodge`, published
- `Coin Collector`, published
- `Neon Shooter`, draft

Only the two published games appear on the home page. Log in as the demo user to see all three in My Games.

## Pages

- `/` shows the platform hero and all published games.
- `/register` creates a new user and logs them in automatically.
- `/login` logs in existing users.
- `/create` is protected and shows the next-milestone generation placeholder.
- `/my-games` is protected and lets the current user publish or unpublish games.
- `/play/[gameId]` shows game details and a runtime placeholder.

## API

Auth:

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`

Games:

- `GET /api/games`
- `GET /api/games/[gameId]`
- `POST /api/games/[gameId]/publish`
- `POST /api/games/[gameId]/unpublish`
- `POST /api/games/[gameId]/play`
- `GET /api/my/games`

## Session Notes

The app stores a signed session token in an httpOnly cookie. Set a strong `SESSION_SECRET` for non-local environments.

## Future Milestones

- AI game generation from prompts
- Async generation tasks and progress UI
- Generated game versions and asset storage
- Runtime iframe or canvas integration
- More social and discovery features
