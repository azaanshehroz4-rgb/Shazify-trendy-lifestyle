
const fs = require("node:fs");
const path = require("node:path");
const { loadEnvConfig } = require("@next/env");

loadEnvConfig(process.cwd());

const { cert, getApps, initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

async function main() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error("Firebase Admin environment variables are missing.");
  }

  const app =
    getApps().length === 0
      ? initializeApp({
          credential: cert({
            projectId,
            clientEmail,
            privateKey,
          }),
        })
      : getApps()[0];

  const db = getFirestore(app);

  const collectionNames = ["reviews", "privateReviewData"];
  const backup = {
    projectId,
    createdAt: new Date().toISOString(),
    collections: {},
  };

  for (const collectionName of collectionNames) {
    const snapshot = await db.collection(collectionName).get();

    backup.collections[collectionName] = snapshot.docs.map((doc) => ({
      id: doc.id,
      data: doc.data(),
    }));

    console.log(
      `${collectionName}: ${snapshot.size} documents read`
    );
  }

  const backupDirectory = path.join(process.cwd(), "backups");

  fs.mkdirSync(backupDirectory, { recursive: true });

  const timestamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-");

  const filePath = path.join(
    backupDirectory,
    `reviews-backup-${timestamp}.json`
  );

  fs.writeFileSync(
    filePath,
    JSON.stringify(backup, null, 2),
    "utf8"
  );

  console.log("\nBackup created successfully.");
  console.log(`File: ${filePath}`);
  console.log(
    `Total documents: ${
      backup.collections.reviews.length +
      backup.collections.privateReviewData.length
    }`
  );

  await app.delete();
}

main().catch((error) => {
  console.error("BACKUP FAILED:", error.message);
  process.exitCode = 1;
});
