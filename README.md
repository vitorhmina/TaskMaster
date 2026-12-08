# TaskMaster

A project management app for Android. Administrators create projects and accounts, project managers plan the tasks and the team of their projects, and everyone records their work on the tasks they're given. The app talks to a REST API backed by PostgreSQL.

Course project for the BSc in Informatics Engineering, IPVC/ESTG, 2023/2024. The Android app was built by a group of three; the API is my work.

**Stack:** Kotlin, Retrofit · Node.js, Express, Prisma, JWT · PostgreSQL

<p>
  <img src="docs/demo.gif" alt="A project manager signs in, opens a project, its tasks and the team of one task" width="260">
  <img src="docs/screenshots/projects.png" alt="Projects with their status, due date and completed tasks" width="260">
  <img src="docs/screenshots/task-team.png" alt="The people on a task with their progress and time spent" width="260">
</p>

## Try it

Install [TaskMaster.apk](https://github.com/vitorhmina/TaskMaster/releases/latest/download/TaskMaster.apk) on an Android phone (Android 7 or later; allow installing from your browser when asked). It uses the API deployed at `https://task-master-api-delta.vercel.app/api/`. Sign in with one of the demo accounts:

| Role | Email | Password |
|---|---|---|
| Project manager | `manager.demo@example.com` | `demo1234` |
| User | `user.demo@example.com` | `demo1234` |

## Features

- **Administrators** create, edit and delete users and projects, and put people on projects.
- **Project managers** see the projects they manage, create and edit their tasks, assign project members to tasks and rate their work.
- **Users** see their projects and tasks, and record the date, place, progress and time spent on each task.
- Sign-up and sign-in with JWT, profile editing, and a screen for when there's no connection.
- English and Portuguese.

## Architecture

![Architecture: the Android app calls the API over REST, and the API stores everything in PostgreSQL through Prisma](docs/architecture.drawio.svg)

The app calls the API with Retrofit and sends the token from sign-in with every request. The API checks the token, then checks what the user may do with the project, task or observation they ask for: an admin can do anything, a project manager only manages the projects they're assigned to, and a user only sees their own projects and updates their own work on tasks. The database is described in the [ER diagram](api/docs/ER%20Diagram.png) and the Prisma migrations.

```
android/   the Android app (Gradle project)
api/       the REST API: routes, controllers, Prisma schema and migrations, Postman collection
docs/      diagram, screenshots and demo
```

## Run it

### API

You need Node.js 18 or later and a PostgreSQL database.

```bash
cd api
npm ci
export DATABASE_URL="postgresql://user:password@localhost:5432/taskmaster"
export JWT_SECRET="any long random string"
npx prisma migrate deploy
node server.js
```

It listens on port 8080 (`SERVER_PORT` changes it). The migration adds sample data, including an admin: `admin@example.com`, password `admin`. The [Postman collection](api/docs/TaskMaster.postman_collection.json) has a request for each endpoint.

### Android app

Open `android/` in Android Studio and run it. By default the app uses the API deployed on Vercel. To use the API running on your computer from the emulator, build with:

```bash
cd android
./gradlew installDebug -PapiUrl=http://10.0.2.2:8080/api/
```
