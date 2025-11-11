const io = require("socket.io-client");
const readline = require("readline");
const crypto = require("crypto");

const socket = io("http://localhost:3000");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  prompt: "% ",
});

let baseUsername = "";

function computeHash(text) {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

function usernameWithHash(username, hash) {
  return `${username}::HASH:${hash}`;
}

function parseUsernameField(field) {
  if (!field) return { username: "", hash: null };

  const marker = "::HASH:";
  const idx = field.indexOf(marker);

  if (idx === -1) {
    return { username: field, hash: null };
  }

  const username = field.substring(0, idx);
  const hash = field.substring(idx + marker.length);

  return { username, hash };
}

socket.on("connect", () => {
  console.log("Connected to the server");

  rl.question("Enter your username: ", (input) => {
    baseUsername = input;
    console.log(`Welcome, ${baseUsername} to the chat`);
    rl.prompt();

    rl.on("line", (message) => {
      if (message.trim()) {
        const hash = computeHash(message);
        const unameField = usernameWithHash(baseUsername, hash);
        socket.emit("message", { username: unameField, message });
      }
      rl.prompt();
    });
  });
});

socket.on("message", (data) => {
  const rawUsernameField = data && data.username;
  const senderMessage = data && data.message;

  const { username: senderUsernameParsed, hash: senderHash } = parseUsernameField(rawUsernameField);

  if (senderUsernameParsed === baseUsername) {
    rl.prompt();
    return;
  }

  const computed = computeHash(senderMessage || "");

  if (!senderHash) {
    console.log(`${senderUsernameParsed}: ${senderMessage}`);
    console.log("⚠️ The message may have been changed during transmission (no hash present).");
  } else if (senderHash !== computed) {
    console.log(`${senderUsernameParsed}: ${senderMessage}`);
    console.log("⚠️ The message may have been changed during transmission (hash mismatch).");
  } else {
    console.log(`${senderUsernameParsed}: ${senderMessage}`);
  }

  rl.prompt();
});

socket.on("disconnect", () => {
  console.log("Disconnected from server");
  rl.close();
  process.exit(0);
});

rl.on("SIGINT", () => {
  console.log("\nExiting...");
  socket.disconnect();
  rl.close();
  process.exit(0);
});
