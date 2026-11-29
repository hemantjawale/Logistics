import mongoose from 'mongoose'

const documentVersionSchema = new mongoose.Schema(
  {
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      required: true,
      index: true,
    },
    versionNumber: { type: Number, required: true },
    fileName: { type: String, required: true },
    filePath: { type: String, required: true },
    fileSize: { type: Number },
    mimeType: { type: String },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    uploadedByOrgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
    },
    changeNotes: { type: String },
    isCurrentVersion: { type: Boolean, default: true },
  },
  { timestamps: true }
)

documentVersionSchema.index({ documentId: 1, versionNumber: -1 })
documentVersionSchema.index({ documentId: 1, isCurrentVersion: 1 })

export const DocumentVersion = mongoose.model('DocumentVersion', documentVersionSchema)
