import mongoose from 'mongoose'
import dotenv from 'dotenv'
import dns from 'node:dns'
import { fileURLToPath } from 'node:url'
import app from './app.js'

// Resolve configuration from this module, regardless of the launching directory.
dotenv.config({ path: fileURLToPath(new URL('../../../backend/.env', import.meta.url)) })
dns.setServers(['8.8.8.8', '1.1.1.1'])
const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/nextgen_logistics'
await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 })
const port = process.env.INTERNATIONAL_PORT || 5001
app.listen(port, () => console.log(`International server listening on port ${port}`))
