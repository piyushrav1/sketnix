import mongoose from "mongoose";

const pointSchema = new mongoose.Schema(
  {
    x: { type: Number, required: true },
    y: { type: Number, required: true }
  },
  { _id: false }
);

const styleSchema = new mongoose.Schema(
  {
    color: { type: String, required: true },
    width: { type: Number, required: true },
    opacity: { type: Number },
    variant: { type: String },
    fill: { type: String },
    dashed: { type: Boolean },
    fontSize: { type: Number },
    fontWeight: { type: String },
    fontStyle: { type: String },
    textAlign: { type: String },
    fontFamily: { type: String },
    lineHeight: { type: Number },
    textBg: { type: String },
    roughness: { type: Number },
    seed: { type: Number }
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    email: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 32 },
    passwordHash: { type: String, select: false },
    avatar: { type: String, default: "" },
    color: { type: String, default: "#0d9488" },
    provider: { type: String, enum: ["credentials", "google", "guest"], default: "credentials" },
    googleId: { type: String, unique: true, sparse: true },
    emailVerified: { type: Boolean, default: false },
    emailVerificationCodeHash: { type: String, select: false },
    emailVerificationExpiresAt: { type: Date, default: null },
    emailVerificationAttempts: { type: Number, default: 0 },
    passwordResetCodeHash: { type: String, select: false },
    passwordResetExpiresAt: { type: Date, default: null },
    passwordResetAttempts: { type: Number, default: 0 },
    tokenVersion: { type: Number, default: 0 },
    failedLoginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

const roomSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, default: "Untitled board" },
    ownerId: { type: String, index: true, default: null },
    visibility: { type: String, enum: ["public", "private"], default: "public" },
    members: {
      type: [
        {
          userId: { type: String, required: true },
          role: { type: String, enum: ["owner", "editor", "viewer"], default: "editor" }
        }
      ],
      default: []
    },
    strokeCount: { type: Number, default: 0 },
    latestSnapshot: { type: mongoose.Schema.Types.ObjectId, ref: "Snapshot" }
  },
  { timestamps: true }
);

const strokeSchema = new mongoose.Schema(
  {
    strokeID: { type: String, required: true, unique: true },
    roomID: { type: String, required: true, index: true },
    author: {
      id: { type: String, required: true },
      name: { type: String, required: true }
    },
    points: { type: [pointSchema], default: [] },
    style: { type: styleSchema, required: true },
    zIndex: { type: Number, required: true },
    kind: { type: String, default: "stroke" },
    text: { type: String },
    box: {
      width: { type: Number },
      height: { type: Number }
    },
    groupId: { type: String },
    locked: { type: Boolean, default: false },
    angle: { type: Number },
    link: { type: String },
    imageData: { type: String },
    startBinding: { elementId: { type: String } },
    endBinding: { elementId: { type: String } },
    isDeleted: { type: Boolean, default: false, index: true }
  },
  { timestamps: true }
);

const messageSchema = new mongoose.Schema(
  {
    roomID: { type: String, required: true, index: true },
    author: {
      id: { type: String, required: true },
      name: { type: String, required: true }
    },
    body: { type: String, required: true, trim: true, maxlength: 1000 }
  },
  { timestamps: true }
);

const snapshotSchema = new mongoose.Schema(
  {
    roomID: { type: String, required: true, index: true },
    image: { type: String, required: true },
    strokeCount: { type: Number, required: true }
  },
  { timestamps: true }
);

strokeSchema.index({ roomID: 1, zIndex: 1 });
messageSchema.index({ roomID: 1, createdAt: 1 });

export const User = mongoose.models.User || mongoose.model("User", userSchema);
export const Room = mongoose.models.Room || mongoose.model("Room", roomSchema);
export const Stroke = mongoose.models.Stroke || mongoose.model("Stroke", strokeSchema);
export const Message = mongoose.models.Message || mongoose.model("Message", messageSchema);
export const Snapshot = mongoose.models.Snapshot || mongoose.model("Snapshot", snapshotSchema);
