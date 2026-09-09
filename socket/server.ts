import "dotenv/config";
import { Server, Socket } from "socket.io";
import { createServer } from "http";
import { verifyToken } from "../lib/auth/auth";
import { Status } from "@prisma/client";
import {
  changeStatus,
  editMessage,
  removeMessage,
  sendMessage,
  sendUserAttaching,
  sendUserTyping,
} from "./handlers";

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
  } catch (error) {
    next(new Error(`Authentication error: ${error}`));
  }
});

io.on("connection", (socket) => {
  changeStatus(socket.data.userId, Status.ONLINE, io, userMap);

  socket.on("sendMessage", async (data) => {
    try {
      await sendMessage(
        socket.data.chatId,
        socket.data.userId,
        data,
        io,
        userMap,
      );
    } catch (error) {
      console.error("Error creating message:", error);
      socket.emit("error", { message: "Failed to send message" });
    }
  });

  socket.on("updateMessage", async (data) => {
    try {
      await editMessage(
        data.messageId,
        socket.data.chatId,
        socket.data.userId,
        data,
        io,
        userMap,
      );
    } catch (error) {
      console.error("Error updating message:", error);
      socket.emit("error", { message: "Failed to update message" });
    }
  });

  socket.on("deleteMessage", async (data) => {
    try {
      await removeMessage(
        data.messageId,
        socket.data.chatId,
        socket.data.userId,
        io,
        userMap,
      );
    } catch (error) {
      console.error("Error deleting message:", error);
      socket.emit("error", { message: "Failed to delete message" });
    }
  });

  socket.on("activeChanged", async (data) => {
    try {
      const status = data.active ? Status.ONLINE : Status.OFFLINE;
      await changeStatus(socket.data.userId, status, io, userMap);
    } catch (error) {
      console.error("Error updating status:", error);
      socket.emit("error", { message: "Failed to update status" });
    }
  });

  socket.on("userTyping", async (data) => {
    try {
      await sendUserTyping(socket.data.chatId, socket.data.userId, io, userMap);
    } catch (error) {
      console.error("Error sending typing indicator:", error);
      socket.emit("error", { message: "Failed to send typing indicator" });
    }
  });

  socket.on("userAttaching", async (data) => {
    try {
      await sendUserAttaching(
        socket.data.chatId,
        socket.data.userId,
        io,
        userMap,
      );
    } catch (error) {
      console.error("Error sending attaching indicator:", error);
      socket.emit("error", { message: "Failed to send attaching indicator" });
    }
  });

  socket.on("disconnect", () => {
    changeStatus(socket.data.userId, Status.OFFLINE, io, userMap);
  });
});

httpServer.listen(8080, () => {
  console.log("Socket.io server running on port 8080");
});
