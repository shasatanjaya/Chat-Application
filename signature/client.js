const io = require("socket.io-client");
const readline = require("readline");
const crypto = require("crypto");

const socket = io("http://localhost:3000");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  prompt: "% ",
});

let registeredUsername = "";
let username = "";
const users = new Map();

const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
const publicKeyPem = publicKey.export({ type: "spki", format: "pem" });
const privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" });

socket.on("connect", () => {
  console.log("Connected to the server");

  rl.question("Enter your username: ", (input) => {
    registeredUsername = input.trim();
    username = registeredUsername;

    console.log(`Welcome, ${username} to the chat`);

    socket.emit("registerPublicKey", {
      username,
      publicKey: publicKeyPem,
    });

    rl.prompt();

    rl.on("line", (message) => {
      if ((match = message.match(/^!impersonate (\w+)$/))) {
        username = match[1];
        console.log(`Now impersonating as ${username}`);
      } else if (message.match(/^!exit$/)) {
        username = registeredUsername;
        console.log(`Now you are ${username}`);
      } else {
        // Sign message with your own private key
        const signature = crypto.sign("sha256", Buffer.from(message), {
          key: privateKeyPem,
        });

        // Send message with signature
        socket.emit("message", {
          username,
          message,
          signature: signature.toString("base64"),
        });
      }
      rl.prompt();
    });
  });
});

socket.on("init", (keys) => {
  keys.forEach(([user, key]) => users.set(user, key));
  console.log(`\nThere are currently ${users.size} users in the chat`);
  rl.prompt();
});

socket.on("newUser", (data) => {
  const { username, publicKey } = data;
  users.set(username, publicKey);
  console.log(`${username} joined the chat`);
  rl.prompt();
});

socket.on("message", (data) => {
  const { username: senderUsername, message: senderMessage, signature } = data;

  if (senderUsername === username) return;

  let verified = false;
  if (users.has(senderUsername) && signature) {
    try {
      const senderPublicKeyPem = users.get(senderUsername);
      const isValid = crypto.verify("sha256", Buffer.from(senderMessage), crypto.createPublicKey(senderPublicKeyPem), Buffer.from(signature, "base64"));
      verified = isValid;
    } catch (err) {
      verified = false;
    }
  }

  if (verified) {
    console.log(`${senderUsername}: ${senderMessage}`);
  } else {
    console.log(`${senderUsername}: ${senderMessage}`);
    console.log("⚠️ this user is fake");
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
