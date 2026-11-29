import express from 'express'
import cors from 'cors'
import quotesRouter from './routes/quotes.js'
import authRouter from './routes/auth.js'

const app = express()
app.use(cors())
app.use(express.json({ limit: '1mb' }))
app.use('/api/quotes', quotesRouter)
app.use('/api/auth', authRouter)
app.get('/', (req, res) => res.json({ status: 'active', module: 'International Logistics', version: '1.0.0' }))
export default app
