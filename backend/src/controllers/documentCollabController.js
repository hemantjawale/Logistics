import * as documentCollabService from '../services/documentCollabService.js'
import { Document } from '../models/Document.js'

export async function listDocuments(req, res) {
  const documents = await documentCollabService.listShipmentDocuments({
    shipmentId: req.params.shipmentId,
    participantRole: req.shipmentParticipant?.role,
    organizationId: req.activeOrganizationId,
    user: req.user,
  })
  res.json({ documents })
}

export async function uploadShipmentDocument(req, res) {
  const { type, title, fileName, filePath, fileSize, mimeType, transportLegId, expiresAt, isConfidential, visibleToRoles } = req.body
  if (!type || !fileName || !filePath) {
    return res.status(400).json({ error: { message: 'type, fileName, and filePath are required' } })
  }
  const doc = await Document.create({
    shipmentId: req.params.shipmentId,
    transportLegId,
    organizationId: req.activeOrganizationId,
    type,
    title: title || fileName,
    fileName,
    filePath,
    fileSize,
    mimeType,
    source: 'UPLOADED',
    status: 'UPLOADED',
    uploadedById: req.user._id,
    uploadedByOrgId: req.activeOrganizationId,
    expiresAt,
    isConfidential: Boolean(isConfidential),
    visibleToRoles: visibleToRoles || [],
  })
  res.status(201).json({ document: doc })
}

export async function uploadNewVersion(req, res) {
  const result = await documentCollabService.uploadNewDocumentVersion({
    documentId: req.params.documentId,
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
    ...req.body,
  })
  res.status(201).json(result)
}

export async function reviewDocument(req, res) {
  const document = await documentCollabService.reviewShipmentDocument({
    documentId: req.params.documentId,
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
    ...req.body,
  })
  res.json({ document })
}

export async function getVersions(req, res) {
  const versions = await documentCollabService.getDocumentVersions(req.params.documentId)
  res.json({ versions })
}

export async function addComment(req, res) {
  const document = await documentCollabService.addDocumentComment({
    documentId: req.params.documentId,
    userId: req.user._id,
    organizationId: req.activeOrganizationId,
    comment: req.body.comment,
  })
  res.json({ document })
}
