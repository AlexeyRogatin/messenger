import { Server, Socket } from "socket.io";
import { createServer } from "http";
import { verifyToken } from "../lib/auth/auth";
import dotenv from "dotenv";
import { Status } from "@prisma/client";
import {
  changeStatus,
  editMessage,
  removeMessage,
  sendMessage,
  sendUserAttaching,
  sendUserTyping,
} from "./handlers";

dotenv.config();

const httpServer = createServer();
const io = new Server(httpServer, {
  cors: {
    origin: process.env.domain || "http://localhost:3000",
    credentials: true,
  },
});

const userMap = new Map<number, string>();

io.use(async (socket: Socket, next) => {
  const token = socket.handshake.query.token as string;
  if (!token) {
    return next(new Error("Authentication error: token missing"));
  }

  try {
    const decoded = await verifyToken(token);
    socket.data.userId = decoded.userId;
    userMap.set(decoded.userId, socket.id);
    next();
  } catch {
    next(new Error("Authentication error: invalid token"));
  }
});

io.on("connection", (socket) => {
  changeStatus(socket.data.userId, Status.ONLINE, io, userMap);

  socket.on("sendMessage", async (data, next) => {
    try {
      sendMessage(socket.data.chatId, socket.data.userId, data, io, userMap);
      next();
    } catch {
      next(new Error("Error creating message"));
    }
  });

  socket.on("updateMessage", async (data, next) => {
    try {
      editMessage(
        data.messageId,
        socket.data.chatId,
        socket.data.userId,
        data,
        io,
        userMap,
      );
      next();
    } catch {
      next(new Error("Error sending typing indicator"));
    }
  });

  socket.on("deleteMessage", async (data, next) => {
    try {
      removeMessage(
        data.messageId,
        socket.data.chatId,
        socket.data.userId,
        io,
        userMap,
      );
      next();
    } catch {
      next(new Error("Error deleting message"));
    }
  });

  socket.on("activeChanged", async (data, next) => {
    try {
      const status = data.active ? Status.ONLINE : Status.OFFLINE;
      changeStatus(socket.data.userId, status, io, userMap);
      next();
    } catch {
      next(new Error("Error updating status"));
    }
  });

  socket.on("userTyping", async (data, next) => {
    try {
      sendUserTyping(socket.data.chatId, socket.data.userId, io, userMap);
      next();
    } catch {
      next(new Error("Error sending typing indicator"));
    }
  });

  socket.on("userAttaching", async (data, next) => {
    try {
      sendUserAttaching(socket.data.chatId, socket.data.userId, io, userMap);
      next();
    } catch {
      next(new Error("Error sending attaching indicator"));
    }
  });

  socket.on("disconnect", () => {
    changeStatus(socket.data.userId, Status.OFFLINE, io, userMap);
  });
});

httpServer.listen(8080, () => {
  console.log("Socket.io server running on port 8080");
});
