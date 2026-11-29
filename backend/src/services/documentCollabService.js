import { Document } from '../models/Document.js'
import { DocumentVersion } from '../models/DocumentVersion.js'
import { Shipment } from '../models/Shipment.js'
import { ShipmentEvent } from '../models/ShipmentEvent.js'
import { audit } from './auditService.js'
import { createNotification } from './notificationService.js'
import { getIO } from '../sockets/io.js'

export async function listShipmentDocuments({ shipmentId, participantRole, organizationId, user }) {
  const docs = await Document.find({ shipmentId })
    .populate('uploadedById', 'name email role')
    .populate('uploadedByOrgId', 'name orgType')
    .populate('reviewedById', 'name email')
    .populate('verifiedById', 'name email')
    .sort({ createdAt: -1 })
    .lean()

  const isPrivileged = user.role === 'ADMIN' || user.role === 'MANAGER'
  const visibleDocs = docs.filter((doc) => {
    if (isPrivileged) return true
    if (!doc.isConfidential) {
      if (doc.visibleToRoles?.length > 0 && participantRole && !doc.visibleToRoles.includes(participantRole)) {
        return false
      }
      if (doc.visibleToOrgIds?.length > 0 && organizationId && !doc.visibleToOrgIds.map(String).includes(String(organizationId))) {
        return false
      }
      return true
    }
    return (
      (organizationId && String(doc.uploadedByOrgId?._id || doc.uploadedByOrgId || '') === String(organizationId)) ||
      (organizationId && doc.visibleToOrgIds?.map(String).includes(String(organizationId)))
    )
  })

  return visibleDocs
}

export async function uploadNewDocumentVersion({ documentId, fileName, filePath, fileSize, mimeType, actorId, organizationId, changeNotes }) {
  const doc = await Document.findById(documentId)
  if (!doc) throw Object.assign(new Error('Document not found'), { statusCode: 404 })

  await DocumentVersion.updateMany({ documentId }, { $set: { isCurrentVersion: false } })

  const nextVersion = (doc.currentVersion || 1) + 1
  const version = await DocumentVersion.create({
    documentId,
    versionNumber: nextVersion,
    fileName,
    filePath,
    fileSize,
    mimeType,
    uploadedBy: actorId,
    uploadedByOrgId: organizationId,
    changeNotes,
    isCurrentVersion: true,
  })

  doc.fileName = fileName
  doc.filePath = filePath
  doc.fileSize = fileSize
  doc.mimeType = mimeType
  doc.currentVersion = nextVersion
  doc.status = 'UPLOADED'
  doc.rejectionReason = undefined
  await doc.save()

  if (doc.shipmentId) {
    await ShipmentEvent.create({
      shipmentId: doc.shipmentId,
      organizationId,
      type: 'DOCUMENT_VERSION_UPLOADED',
      description: `Uploaded v${nextVersion} of ${doc.type}: ${fileName}`,
      actorId,
      relatedDocumentIds: [doc._id],
    })
  }

  await audit({
    actorId,
    organizationId,
    action: 'DOCUMENT_VERSION_UPLOADED',
    entityType: 'Document',
    entityId: doc._id,
    metadata: { versionNumber: nextVersion, fileName },
  })

  return { document: doc, version }
}

export async function reviewShipmentDocument({ documentId, actorId, organizationId, decision, comment, rejectionReason }) {
  if (!['APPROVED', 'REJECTED', 'VERIFIED'].includes(decision)) {
    throw Object.assign(new Error('Decision must be APPROVED, REJECTED, or VERIFIED'), { statusCode: 400 })
  }
  if (decision === 'REJECTED' && !rejectionReason && !comment) {
    throw Object.assign(new Error('Rejection reason is required'), { statusCode: 400 })
  }

  const doc = await Document.findById(documentId)
  if (!doc) throw Object.assign(new Error('Document not found'), { statusCode: 404 })

  doc.status = decision
  doc.reviewedById = actorId
  doc.reviewedAt = new Date()
  if (decision === 'VERIFIED' || decision === 'APPROVED') {
    doc.verified = true
    doc.verifiedById = actorId
    doc.verifiedAt = new Date()
    doc.rejectionReason = undefined
  } else {
    doc.verified = false
    doc.rejectionReason = rejectionReason || comment
  }

  if (comment) {
    doc.comments.push({ userId: actorId, orgId: organizationId, comment, createdAt: new Date() })
  }
  await doc.save()

  if (doc.shipmentId) {
    await ShipmentEvent.create({
      shipmentId: doc.shipmentId,
      organizationId,
      type: `DOCUMENT_${decision}`,
      description: `Document ${doc.type} marked ${decision}${doc.rejectionReason ? `: ${doc.rejectionReason}` : ''}`,
      actorId,
      relatedDocumentIds: [doc._id],
    })

    try {
      getIO().to(`shipment:${doc.shipmentId}`).emit('shipment:documentUpdated', {
        shipmentId: String(doc.shipmentId),
        document: doc,
      })
    } catch { /* optional */ }
  }

  if (doc.uploadedById) {
    await createNotification({
      userId: doc.uploadedById,
      organizationId: doc.uploadedByOrgId,
      shipmentId: doc.shipmentId,
      type: `DOCUMENT_${decision}`,
      severity: decision === 'REJECTED' ? 'WARNING' : 'SUCCESS',
      importance: decision === 'REJECTED' ? 'HIGH' : 'LOW',
      title: `Document ${decision}: ${doc.type}`,
      message: `Document "${doc.fileName}" was ${decision.toLowerCase()}.${doc.rejectionReason ? ` Reason: ${doc.rejectionReason}` : ''}`,
    })
  }

  await audit({
    actorId,
    organizationId,
    action: `DOCUMENT_${decision}`,
    entityType: 'Document',
    entityId: doc._id,
    metadata: { shipmentId: doc.shipmentId, decision, rejectionReason: doc.rejectionReason },
  })

  return doc
}

export async function getDocumentVersions(documentId) {
  return DocumentVersion.find({ documentId })
    .populate('uploadedBy', 'name email')
    .populate('uploadedByOrgId', 'name orgType')
    .sort({ versionNumber: -1 })
    .lean()
}

export async function addDocumentComment({ documentId, userId, organizationId, comment }) {
  if (!comment || !comment.trim()) {
    throw Object.assign(new Error('Comment is required'), { statusCode: 400 })
  }
  const doc = await Document.findByIdAndUpdate(
    documentId,
    { $push: { comments: { userId, orgId: organizationId, comment: comment.trim(), createdAt: new Date() } } },
    { new: true }
  )
  if (!doc) throw Object.assign(new Error('Document not found'), { statusCode: 404 })
  return doc
}
