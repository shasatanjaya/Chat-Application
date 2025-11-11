const io = require("socket.io-client");
const readline = require("readline");
const crypto = require("crypto");
const fs = require("fs");

const socket = io("http://localhost:3000");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  prompt: "% ",
});

let targetUsername = "";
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
    username = input.trim();
    console.log(`Welcome, ${username} to the chat`);

    socket.emit("registerPublicKey", {
      username,
      publicKey: publicKeyPem,
    });

    rl.prompt();

    rl.on("line", (input) => {
      if ((match = input.match(/^!secret (\w+)$/))) {
        targetUsername = match[1];
        console.log(`Now secretly chatting with ${targetUsername}`);
      } else if (input.match(/^!exit$/)) {
        console.log(`Stopped secret chat.`);
        targetUsername = "";
      } else {
        let messageToSend = input;

        if (targetUsername && users.has(targetUsername)) {
          const targetPublicKeyPem = users.get(targetUsername);
          const targetPublicKey = crypto.createPublicKey(targetPublicKeyPem);
          const encryptedBuffer = crypto.publicEncrypt(targetPublicKey, Buffer.from(input, "utf8"));
          messageToSend = encryptedBuffer.toString("base64");
        } else if (targetUsername && !users.has(targetUsername)) {
          console.log(`Public key for ${targetUsername} not found.`);
          targetUsername = "";
        }

        socket.emit("message", { username, message: messageToSend });
      }
      rl.prompt();
    });
  });
});

socket.on("init", (keys) => {
  keys.forEach(([user, key]) => users.set(user, key));
  console.log(`\nCurrently ${users.size} users in chat`);
  rl.prompt();
});

socket.on("newUser", (data) => {
  const { username, publicKey } = data;
  users.set(username, publicKey);
  console.log(`${username} joined the chat`);
  rl.prompt();
});

socket.on("message", (data) => {
  const { username: senderUsername, message: senderMessage } = data;

  if (senderUsername === username) return;

  let displayMessage = senderMessage;
  try {
    const decryptedBuffer = crypto.privateDecrypt(crypto.createPrivateKey(privateKeyPem), Buffer.from(senderMessage, "base64"));
    displayMessage = decryptedBuffer.toString("utf8");
    console.log(`${senderUsername} (secret message): ${displayMessage}`);
  } catch (err) {
    console.log(`${senderUsername}: ${senderMessage}`);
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
