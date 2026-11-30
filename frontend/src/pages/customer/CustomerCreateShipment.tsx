import type { Point, Shipment } from '../../types'
import type { RazorpayOrder } from '../../razorpay'
import type { RazorpayResponse } from '../../razorpay'
import { getErrorMessage } from '../../utils/errorHandler'
import React, { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { api } from '../../lib/api'
import { toast } from 'react-hot-toast'
import {
    Package,
    MapPin,
    Truck,
    CreditCard,
    Camera,
    AlertCircle,
    ReceiptText,
    ChevronRight,
    TrendingUp,
    Loader2,
    Trash2,
    Globe,
    Users,
    Sparkles
} from 'lucide-react'
import LocationSearch from '../../components/LocationSearch'
import { formatCurrency } from '../../utils'
import { PACKAGE_DIMENSIONS } from '../../constants'


export default function CustomerCreateShipment() {
    const { user } = useAuth()
    const navigate = useNavigate()
    const [searchParams] = useSearchParams()
    const [transportMode, setTransportMode] = useState(() => ['ROAD', 'RAIL', 'SEA'].includes(searchParams.get('mode') || '') ? searchParams.get('mode')! : 'ROAD')
    const [businessType, setBusinessType] = useState(() => ['B2B', 'B2C', 'C2C'].includes(searchParams.get('business') || '') ? searchParams.get('business')! : 'B2C')
    const requiresQuote = transportMode !== 'ROAD'

    const [loading, setLoading] = useState(false)
    const [step, setStep] = useState(1)
    const [paymentOption, setPaymentOption] = useState<'PAY_NOW' | 'PAY_LATER'>('PAY_NOW')
    const [formData, setFormData] = useState({
        origin: null as Point | null,
        destination: null as Point | null,
        goodsImages: [] as string[],
        weight: 0,
        dimensions: '',
        deliveryType: 'standard' as 'standard' | 'express',
        category: 'KIRANA' as 'KIRANA' | 'DAWAI' | 'KAPDA' | 'DAIRY' | 'AUTO_PARTS' | 'ELECTRONICS' | 'CUSTOM',
        customCategory: '',
        notes: '',
        consigneeName: '',
        consigneeContact: ''
    })

    const [pricingMode, setPricingMode] = useState<'AUTO' | 'CUSTOM'>('AUTO')
    const [customPrice, setCustomPrice] = useState<number | ''>('')
    const [estimatedCost, setEstimatedCost] = useState(0)
    const [createdShipment, setCreatedShipment] = useState<Shipment | null>(null)
    const [razorpayOrder, setRazorpayOrder] = useState<RazorpayOrder | null>(null)

    // Trade & Connected Partner Ecosystem state
    const [tradeType, setTradeType] = useState<'DOMESTIC_ONLY' | 'EXPORT'>('DOMESTIC_ONLY')
    const [incoterms, setIncoterms] = useState('FOB')
    const [hsCode, setHsCode] = useState('')
    const [destinationCountry, setDestinationCountry] = useState('')
    const [availablePartners, setAvailablePartners] = useState<any[]>([])
    const [selectedForwarderId, setSelectedForwarderId] = useState('')
    const [selectedBrokerId, setSelectedBrokerId] = useState('')
    const [selectedTransporterId, setSelectedTransporterId] = useState('')
    const [broadcastRfq, setBroadcastRfq] = useState(false)

    useEffect(() => {
        api.get('/marketplace/partners')
            .then((res) => {
                const raw = res.data?.partners || []
                const normalized = raw.map((item: any) => item.partner || item).filter((p: any) => p?.organizationId)
                setAvailablePartners(normalized)
            })
            .catch(() => { /* optional partner directory */ })
    }, [])

    const isPhoneValid = /^(\+91)?[6-9]\d{9}$/.test(formData.consigneeContact)



    // ... existing imports ...

    const [isCustomDimensions, setIsCustomDimensions] = useState(false)
    // ... existing state ...

    // Replace the local useEffect with API call
    useEffect(() => {
        if (!formData.origin || !formData.destination || requiresQuote) return
        let active = true
        setEstimatedCost(0)

        const fetchEstimate = async () => {
            try {
                const res = await api.post('/shipments/estimate', {
                    origin: formData.origin,
                    destination: formData.destination,
                    weight: Number(formData.weight),
                    dimensions: formData.dimensions,
                    delivery_type: formData.deliveryType,
                    shipmentType: formData.category
                })

                if (active && res.data.serviceable) {
                    setEstimatedCost(res.data.estimated_cost)
                }
            } catch (err) {
                console.error('Estimation failed', err)
            }
        }

        const timer = setTimeout(() => {
            if (formData.weight > 0) fetchEstimate()
        }, 800)

        return () => { active = false; clearTimeout(timer) }
    }, [formData.origin, formData.destination, formData.weight, formData.dimensions, formData.deliveryType, formData.category, requiresQuote])

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || [])
        if (formData.goodsImages.length + files.length > 6 || files.some(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 200 * 1024)) {
            toast.error('Choose up to 6 JPG, PNG, or WebP images, each under 200 KB')
            return
        }
        try {
            const images = await Promise.all(files.map(file => new Promise<string>((resolve, reject) => {
                const reader = new FileReader()
                reader.onload = () => resolve(String(reader.result))
                reader.onerror = reject
                reader.readAsDataURL(file)
            })))
            setFormData(previous => ({ ...previous, goodsImages: [...previous.goodsImages, ...images].slice(0, 6) }))
        } catch { toast.error('Could not read the selected images') }
    }

    const removeImage = (index: number) => {
        setFormData(prev => ({
            ...prev,
            goodsImages: prev.goodsImages.filter((_, i) => i !== index)
        }))
    }

    const handleSubmit = async () => {
        if (!formData.origin || !formData.destination) {
            toast.error('Please select both origin and destination')
            return
        }

        if (!Number.isFinite(formData.weight) || formData.weight <= 0 || !formData.dimensions.trim() || !formData.consigneeName.trim() || !isPhoneValid) {
            toast.error('Enter a positive weight, dimensions, recipient name, and valid phone number')
            return
        }
        setLoading(true)
        try {
            const payload = {
                origin: formData.origin,
                destination: formData.destination,
                paymentOption: requiresQuote ? 'PAY_LATER' : paymentOption,
                transportMode,
                businessType,
                pricingMode: requiresQuote ? 'AUTO' : pricingMode,
                customPrice: pricingMode === 'CUSTOM' ? Number(customPrice) || undefined : undefined,
                category: formData.category === 'CUSTOM' ? undefined : formData.category,
                customCategory: formData.category === 'CUSTOM' ? formData.customCategory || undefined : undefined,
                packageDetails: {
                    weight: formData.weight,
                    dimensions: formData.dimensions
                },
                deliveryType: formData.deliveryType,
                goodsImages: formData.goodsImages,
                consigneeName: formData.consigneeName,
                consigneeContact: formData.consigneeContact.startsWith('+91') ? formData.consigneeContact : `+91${formData.consigneeContact}`,
                tradeType,
                geographicType: tradeType === 'EXPORT' ? 'INTERNATIONAL' : 'DOMESTIC',
                incoterms: tradeType === 'EXPORT' ? incoterms : undefined,
                hsCode: tradeType === 'EXPORT' && hsCode.trim() ? hsCode.trim() : undefined,
                destinationCountry: tradeType === 'EXPORT' && destinationCountry.trim() ? destinationCountry.trim() : undefined,
                selectedPartners: [
                    selectedForwarderId ? { organizationId: selectedForwarderId, role: 'FREIGHT_FORWARDER' } : null,
                    selectedBrokerId ? { organizationId: selectedBrokerId, role: 'CUSTOMS_BROKER' } : null,
                    selectedTransporterId ? { organizationId: selectedTransporterId, role: 'TRANSPORTER' } : null,
                ].filter(Boolean),
                broadcastRfq,
            }

            console.log('Submitting Payload:', payload)

            const res = await api.post('/customer/shipments', payload)
            setCreatedShipment(res.data.shipment)

            if (requiresQuote) setPaymentOption('PAY_LATER')
            if ((res.data.paymentOption || paymentOption) === 'PAY_NOW' && res.data.razorpayOrder) {
                setRazorpayOrder(res.data.razorpayOrder)
                setStep(3) // Move to Payment Step
                toast.success('Shipment created! Proceed to payment.')
            } else {
                setStep(4) // Directly show success with Pay Later info
                toast.success('Shipment created with Pay Later option.')
            }


        } catch (err: unknown) {
            console.error('Create Shipment Error Object:', err)
            toast.error(getErrorMessage(err))
        } finally {
            setLoading(false)
        }
    }

    const handlePayment = async () => {
        if (!razorpayOrder || !createdShipment) return

        // Razorpay Test / Sandbox Mode fallback
        if (String(razorpayOrder.orderId).startsWith('order_test_')) {
            try {
                setLoading(true)
                const res = await api.post('/customer/payments/verify', {
                    razorpayOrderId: razorpayOrder.orderId,
                    razorpayPaymentId: `pay_test_${Date.now().toString(36)}`,
                    razorpaySignature: 'test_signature'
                })
                setCreatedShipment(res.data.shipment)
                toast.success('Test payment successful!')
                setStep(4)
            } catch (err) {
                toast.error('Test payment verification failed')
                console.error('Test Verification Error:', err)
            } finally {
                setLoading(false)
            }
            return
        }

        const razorpayKey = (razorpayOrder as RazorpayOrder & { keyId?: string }).keyId || import.meta.env.VITE_RAZORPAY_KEY_ID
        if (!window.Razorpay || !razorpayKey) {
            toast.error('Payment gateway is unavailable. Please contact support or try again later.')
            return
        }

        const options = {
            key: razorpayKey,
            amount: razorpayOrder.amount * 100,
            currency: razorpayOrder.currency,
            name: 'JSHS Logistics',
            description: `Shipment Payment - ${createdShipment.referenceId}`,
            order_id: razorpayOrder.orderId,
            handler: async (response: RazorpayResponse) => {
                try {
                    const res = await api.post('/customer/payments/verify', {
                        razorpayOrderId: response.razorpay_order_id,
                        razorpayPaymentId: response.razorpay_payment_id,
                        razorpaySignature: response.razorpay_signature
                    })
                    // Update the local createdShipment with the now-real shipment from DB
                    setCreatedShipment(res.data.shipment)
                    toast.success('Payment successful!')
                    setStep(4) // Success Step
                } catch (err) {
                    toast.error('Payment verification failed')
                    console.error('Verification Error:', err)
                }
            },
            prefill: {
                name: user?.name,
                email: user?.email,
            },
            theme: { color: '#4F46E5' },
            modal: {
                ondismiss: async () => {
                    try {
                        await api.post('/customer/payments/failure', {
                            razorpayOrderId: razorpayOrder.orderId,
                            shipmentId: 'PENDING',
                            error: 'Payment cancelled by user'
                        })
                    } catch (e) {
                        console.error('Failed to log payment cancellation', e)
                    }
                }
            }
        }

        const rzp = new window.Razorpay(options)
        rzp.open()
    }

    return (
        <div className="max-w-4xl mx-auto space-y-8 pb-12">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-4">
                <div>
                    <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Create Shipment</h1>
                    <p className="text-slate-500 dark:text-slate-400 mt-1">Book a new consignment with real-time AI categorization.</p>
                </div>
                <div className="flex items-center gap-2 text-sm text-slate-500 bg-slate-100 dark:bg-white/5 px-4 py-2 rounded-full">
                    <Truck className="h-4 w-4" />
                    <span>Professional Network</span>
                </div>
            </div>

            {step < 3 && <div className="glass-card grid gap-5 sm:grid-cols-2">
                <label className="space-y-2 text-sm font-semibold">Transport mode
                    <select aria-label="Transport mode" className="input-glass mt-2" value={transportMode} onChange={e => setTransportMode(e.target.value)}>
                        <option value="ROAD">Road logistics</option><option value="RAIL">Railway logistics</option><option value="SEA">Ship logistics</option>
                    </select>
                </label>
                <label className="space-y-2 text-sm font-semibold">Shipping relationship
                    <select aria-label="Shipping relationship" className="input-glass mt-2" value={businessType} onChange={e => setBusinessType(e.target.value)}>
                        <option value="B2B">B2B — Business to business</option><option value="B2C">B2C — Business to consumer</option><option value="C2C">C2C — Consumer to consumer</option>
                    </select>
                </label>
                {requiresQuote && <p className="sm:col-span-2 text-sm text-slate-500">Select the origin and destination {transportMode === 'RAIL' ? 'stations' : 'ports'}. Submit a quote request; our team will confirm carrier availability, price, and schedule before payment.</p>}
            </div>}
            {/* Progress Steps */}
            <div className="grid grid-cols-4 gap-4">
                {[
                    { icon: MapPin, label: 'Route' },
                    { icon: Package, label: 'Details' },
                    { icon: CreditCard, label: 'Payment' },
                    { icon: ReceiptText, label: 'Invoice' }
                ].map((s, i) => (
                    <div key={i} className="flex flex-col items-center gap-2">
                        <div className={`h-10 w-10 rounded-full flex items-center justify-center transition-all ${step > i + 1 ? 'bg-emerald-500 text-white' :
                            step === i + 1 ? 'bg-indigo-600 text-white ring-4 ring-indigo-500/20' :
                                'bg-slate-200 dark:bg-white/10 text-slate-500'
                            }`}>
                            <s.icon className="h-5 w-5" />
                        </div>
                        <span className={`text-xs font-medium ${step === i + 1 ? 'text-indigo-600' : 'text-slate-500'}`}>{s.label}</span>
                    </div>
                ))}
            </div>

            {/* Step 1: Route Selection */}
            {step === 1 && (
                <div className="glass-card p-6 space-y-6 animate-in fade-in slide-in-from-bottom-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="space-y-4">
                            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Pickup Location</label>
                            <LocationSearch
                                value={formData.origin}
                                onChange={(loc) => setFormData(prev => ({ ...prev, origin: loc }))}
                                placeholder="Enter pickup address..."
                            />
                        </div>
                        <div className="space-y-4">
                            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Dropoff Location</label>
                            <LocationSearch
                                value={formData.destination}
                                onChange={(loc) => setFormData(prev => ({ ...prev, destination: loc }))}
                                placeholder="Enter destination address..."
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-4">
                        <div className="space-y-4">
                            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Consignee Name</label>
                            <input
                                type="text"
                                value={formData.consigneeName}
                                onChange={(e) => setFormData(prev => ({ ...prev, consigneeName: e.target.value }))}
                                className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none"
                                placeholder="Enter recipient's name"
                            />
                        </div>
                        <div className="space-y-4">
                            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Consignee Number</label>
                            <input
                                type="text"
                                value={formData.consigneeContact}
                                onChange={(e) => setFormData(prev => ({ ...prev, consigneeContact: e.target.value }))}
                                className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none"
                                placeholder="Enter recipient's contact number"
                            />
                        </div>
                    </div>

                    <div className="pt-6 flex justify-end">
                        <button
                            onClick={() => setStep(2)}
                            disabled={!formData.origin || !formData.destination || !formData.consigneeName || !isPhoneValid}
                            className={`px-6 py-3 text-white rounded-xl font-bold transition-all flex items-center gap-2 ${!formData.origin || !formData.destination || !formData.consigneeName || !isPhoneValid
                                ? 'bg-slate-300 cursor-not-allowed opacity-50'
                                : 'bg-indigo-600 hover:bg-indigo-700 shadow-lg shadow-indigo-500/25'
                                }`}
                        >
                            {isPhoneValid ? (
                                <>Next Step <ChevronRight className="h-5 w-5" /></>
                            ) : formData.consigneeContact ? (
                                <>Invalid Number</>
                            ) : (
                                <>Enter Number</>
                            )}
                        </button>
                    </div>
                </div>
            )}

            {/* Step 2: Package Details & AI Categorization */}
            {step === 2 && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 animate-in fade-in slide-in-from-bottom-4">
                    <div className="lg:col-span-2 space-y-8">
                        <div className="glass-card p-6 space-y-6">
                            <h2 className="text-xl font-bold">Package Information</h2>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-2">
                                    <label className="text-sm font-medium">Estimated Weight (kg)</label>
                                    <input
                                        type="number"
                                        min={0.001}
                                        step="any"
                                        max={requiresQuote ? undefined : 1000}
                                        value={formData.weight || ''}
                                        onChange={(e) => {
                                            const val = Number(e.target.value)
                                            if (!requiresQuote && val > 1000) return
                                            setFormData(prev => ({ ...prev, weight: val }))
                                        }}
                                        className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none"
                                        placeholder={requiresQuote ? "Cargo weight in kg" : "e.g. 50 (Max 1000kg)"}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-sm font-medium">Dimensions</label>
                                    <select
                                        value={isCustomDimensions ? 'custom' : formData.dimensions}
                                        onChange={(e) => {
                                            if (e.target.value === 'custom') {
                                                setIsCustomDimensions(true)
                                                setFormData(prev => ({ ...prev, dimensions: '' }))
                                            } else {
                                                setIsCustomDimensions(false)
                                                setFormData(prev => ({ ...prev, dimensions: e.target.value }))
                                            }
                                        }}
                                        className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none mb-2"
                                    >
                                        {PACKAGE_DIMENSIONS.map(d => (
                                            <option key={d.value} value={d.value}>{d.label}</option>
                                        ))}
                                    </select>
                                    {isCustomDimensions && (
                                        <input
                                            type="text"
                                            value={formData.dimensions}
                                            onChange={(e) => setFormData(prev => ({ ...prev, dimensions: e.target.value }))}
                                            className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none"
                                            placeholder="e.g. 100 x 80 x 60"
                                        />
                                    )}
                                </div>
                            </div>

                            <div className="space-y-4">
                                <div className="space-y-2">
                                    <label className="text-sm font-medium">Goods Category</label>
                                    <select
                                        value={formData.category}
                                        onChange={(e) => setFormData(prev => ({ ...prev, category: e.target.value as typeof formData.category }))}
                                        className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none"
                                    >
                                        <option value="KIRANA">Kirana (Grocery)</option>
                                        <option value="DAWAI">Dawai (Pharma)</option>
                                        <option value="KAPDA">Kapda (Textiles)</option>
                                        <option value="DAIRY">Dairy / Perishables</option>
                                        <option value="AUTO_PARTS">Auto Parts</option>
                                        <option value="ELECTRONICS">Electronics</option>
                                        <option value="CUSTOM">Other (Custom)</option>
                                    </select>
                                    {formData.category === 'CUSTOM' && (
                                        <input
                                            type="text"
                                            value={formData.customCategory}
                                            onChange={(e) => setFormData(prev => ({ ...prev, customCategory: e.target.value }))}
                                            className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none mt-2"
                                            placeholder="Enter custom goods category (e.g. Machinery, Furniture)"
                                        />
                                    )}
                                </div>
                                <label className="text-sm font-medium">Upload Photos of Goods (For AI Categorization)</label>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                                    {formData.goodsImages.map((img, i) => (
                                        <div key={i} className="relative aspect-square rounded-xl overflow-hidden group border border-slate-200 dark:border-white/10">
                                            <img src={img} alt="Product" className="w-full h-full object-cover" />
                                            <button
                                                onClick={() => removeImage(i)}
                                                className="absolute top-2 right-2 p-1.5 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                                            >
                                                <Trash2 className="h-3 w-3" />
                                            </button>
                                        </div>
                                    ))}
                                    <label className="flex flex-col items-center justify-center aspect-square border-2 border-dashed border-slate-200 dark:border-white/10 rounded-xl hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer">
                                        <Camera className="h-8 w-8 text-slate-400" />
                                        <span className="text-xs text-slate-500 mt-2">Add Photo</span>
                                        <input type="file" multiple className="hidden" accept="image/*" onChange={handleImageUpload} />
                                    </label>
                                </div>
                            </div>
                        </div>

                        {/* One Shipment, One Platform: Trade & Partner Connection */}
                        <div className="glass-card p-6 space-y-5 border border-indigo-200/60 dark:border-indigo-500/20">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div>
                                    <h3 className="text-lg font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                                        <Users className="h-5 w-5 text-indigo-500" />
                                        Connect Logistics Partners (Optional)
                                    </h3>
                                    <p className="text-xs text-slate-500">
                                        Unify your exporter order with a Freight Forwarder, Customs Broker, and Transporter on one digital platform.
                                    </p>
                                </div>
                                <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                                    <button
                                        type="button"
                                        onClick={() => setTradeType('DOMESTIC_ONLY')}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${tradeType === 'DOMESTIC_ONLY' ? 'bg-white dark:bg-slate-700 text-indigo-600 shadow-sm' : 'text-slate-500'}`}
                                    >
                                        Domestic
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setTradeType('EXPORT')}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-all ${tradeType === 'EXPORT' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500'}`}
                                    >
                                        <Globe className="h-3.5 w-3.5" /> Export
                                    </button>
                                </div>
                            </div>

                            {tradeType === 'EXPORT' && (
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-indigo-50/60 dark:bg-indigo-500/10 border border-indigo-200/50 dark:border-indigo-500/20">
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Incoterms</label>
                                        <select
                                            value={incoterms}
                                            onChange={(e) => setIncoterms(e.target.value)}
                                            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-semibold"
                                        >
                                            <option value="FOB">FOB (Free On Board)</option>
                                            <option value="CIF">CIF (Cost, Insurance & Freight)</option>
                                            <option value="EXW">EXW (Ex Works)</option>
                                            <option value="DDP">DDP (Delivered Duty Paid)</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">HS Code</label>
                                        <input
                                            value={hsCode}
                                            onChange={(e) => setHsCode(e.target.value)}
                                            placeholder="e.g. 3004.90"
                                            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Destination Country</label>
                                        <input
                                            value={destinationCountry}
                                            onChange={(e) => setDestinationCountry(e.target.value)}
                                            placeholder="e.g. UAE, Germany, USA"
                                            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs"
                                        />
                                    </div>
                                </div>
                            )}

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Freight Forwarder</label>
                                    <select
                                        value={selectedForwarderId}
                                        onChange={(e) => setSelectedForwarderId(e.target.value)}
                                        className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-white/10 text-xs font-medium outline-none focus:border-indigo-500"
                                    >
                                        <option value="">-- Optional / Auto --</option>
                                        {availablePartners
                                            .filter((p) => p.organizationId?.orgType === 'FREIGHT_FORWARDER')
                                            .map((p) => (
                                                <option key={p._id} value={p.organizationId._id}>
                                                    {p.organizationId.name} ({p.organizationId.performanceMetrics?.onTimeDeliveryRate || 95}% On-Time)
                                                </option>
                                            ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Customs Broker (CHA)</label>
                                    <select
                                        value={selectedBrokerId}
                                        onChange={(e) => setSelectedBrokerId(e.target.value)}
                                        className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-white/10 text-xs font-medium outline-none focus:border-indigo-500"
                                    >
                                        <option value="">-- Optional / Auto --</option>
                                        {availablePartners
                                            .filter((p) => p.organizationId?.orgType === 'CUSTOMS_BROKER')
                                            .map((p) => (
                                                <option key={p._id} value={p.organizationId._id}>
                                                    {p.organizationId.name} ({p.organizationId.performanceMetrics?.onTimeDeliveryRate || 96}% On-Time)
                                                </option>
                                            ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Transporter</label>
                                    <select
                                        value={selectedTransporterId}
                                        onChange={(e) => setSelectedTransporterId(e.target.value)}
                                        className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-white/10 text-xs font-medium outline-none focus:border-indigo-500"
                                    >
                                        <option value="">-- Optional / Platform Fleet --</option>
                                        {availablePartners
                                            .filter((p) => p.organizationId?.orgType === 'TRANSPORTER')
                                            .map((p) => (
                                                <option key={p._id} value={p.organizationId._id}>
                                                    {p.organizationId.name} ({p.organizationId.performanceMetrics?.onTimeDeliveryRate || 94}% On-Time)
                                                </option>
                                            ))}
                                    </select>
                                </div>
                            </div>

                            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={broadcastRfq}
                                    onChange={(e) => setBroadcastRfq(e.target.checked)}
                                    className="h-4 w-4 rounded text-indigo-600"
                                />
                                <Sparkles className="h-4 w-4 text-amber-500 shrink-0" />
                                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                    Also broadcast an open RFQ to the Partner Marketplace so forwarders & brokers can submit competitive quotes
                                </span>
                            </label>
                        </div>

                        <div className="flex justify-between items-center">
                            <button
                                onClick={() => setStep(1)}
                                className="px-6 py-3 text-slate-600 font-bold hover:text-slate-900 transition-colors"
                            >
                                Back
                            </button>
                            <button
                                onClick={handleSubmit}
                                disabled={loading || formData.weight <= 0 || !formData.dimensions.trim() || !formData.consigneeName.trim() || !isPhoneValid || (!requiresQuote && pricingMode === 'CUSTOM' && (!customPrice || Number(customPrice) <= 0))}
                                className="px-8 py-3 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 disabled:opacity-50 transition-all flex items-center gap-2"
                            >
                                {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : requiresQuote ? 'Request Quote' : 'Confirm & Proceed'}
                                {!loading && <ChevronRight className="h-5 w-5" />}
                            </button>
                        </div>
                    </div>

                    <div className="space-y-6">
                        <div className="glass-card p-6 bg-gradient-to-br from-indigo-500/10 to-cyan-500/10 border-indigo-200 dark:border-indigo-500/20">
                            <div className="flex items-center gap-2 text-indigo-600 mb-4">
                                <TrendingUp className="h-5 w-5" />
                                <h3 className="font-bold">{requiresQuote ? 'Carrier quote' : 'Cost Estimate'}</h3>
                            </div>
                            <div className="text-4xl font-black text-slate-900 dark:text-white">
                                {requiresQuote ? 'On request' : pricingMode === 'CUSTOM' && customPrice
                                    ? formatCurrency(Number(customPrice))
                                    : formatCurrency(estimatedCost)}
                            </div>
                            <p className="text-xs text-slate-500 mt-2">{requiresQuote ? 'Pricing and schedules are confirmed after review.' : 'Indicative road estimate. Final charges are confirmed with your booking.'}</p>

                            {!requiresQuote && <div className="mt-6 space-y-3 pt-6 border-t border-slate-200 dark:border-white/10">
                                <div className="flex justify-between text-xs font-semibold text-slate-500">
                                    <span>Pricing Mode</span>
                                    <div className="flex gap-3">
                                        <label className="flex items-center gap-1 cursor-pointer">
                                            <input
                                                type="radio"
                                                className="h-3 w-3 text-indigo-600"
                                                checked={pricingMode === 'AUTO'}
                                                onChange={() => setPricingMode('AUTO')}
                                            />
                                            <span>Auto</span>
                                        </label>
                                        <label className="flex items-center gap-1 cursor-pointer">
                                            <input
                                                type="radio"
                                                className="h-3 w-3 text-indigo-600"
                                                checked={pricingMode === 'CUSTOM'}
                                                onChange={() => setPricingMode('CUSTOM')}
                                            />
                                            <span>Custom</span>
                                        </label>
                                    </div>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span className="text-slate-500">Service Fee</span>
                                    <span className="font-medium">{formatCurrency(100)}</span>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span className="text-slate-500">Distance Charge</span>
                                    <span className="font-medium">{formatCurrency(Math.max(0, estimatedCost - 100 - (formData.weight * 2)))}</span>
                                </div>
                                <div className="flex justify-between text-sm text-green-600 font-bold">
                                    <span>Hacknova Demo Mode</span>
                                    <span>- ₹{Math.max(0, estimatedCost - 1)}</span>
                                </div>
                                {pricingMode === 'CUSTOM' && (
                                    <div className="space-y-1 text-sm">
                                        <label className="text-slate-500">Enter your own price (₹)</label>
                                        <input
                                            type="number"
                                            min={1}
                                            value={customPrice}
                                            onChange={(e) => setCustomPrice(e.target.value === '' ? '' : Number(e.target.value))}
                                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2 focus:ring-2 focus:ring-indigo-500 outline-none"
                                            placeholder="e.g. 5000"
                                        />
                                    </div>
                                )}

                                <div className="flex justify-between text-sm font-medium pt-2 items-center">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="radio"
                                            className="h-4 w-4 text-indigo-600"
                                            checked={paymentOption === 'PAY_NOW'}
                                            onChange={() => setPaymentOption('PAY_NOW')}
                                        />
                                        <span>Pay Now (demo charge)</span>
                                    </label>
                                    <span className="text-indigo-600 font-bold">₹1.00</span>
                                </div>
                                <div className="flex justify-between text-sm font-medium items-center">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="radio"
                                            className="h-4 w-4 text-indigo-600"
                                            checked={paymentOption === 'PAY_LATER'}
                                            onChange={() => setPaymentOption('PAY_LATER')}
                                        />
                                        <span>Pay Later (invoice / offline)</span>
                                    </label>
                                    <span className="text-slate-500 font-semibold">₹{estimatedCost}</span>
                                </div>
                            </div>}
                        </div>

                        <div className="glass-card p-4 space-y-3 bg-amber-50 dark:bg-amber-500/5 border-amber-200 dark:border-amber-500/20">
                            <div className="flex gap-3 text-amber-700 dark:text-amber-400">
                                <AlertCircle className="h-5 w-5 shrink-0" />
                                <div className="text-sm">
                                    <p className="font-bold">Approval Required</p>
                                    <p className="mt-1 opacity-80">Shipments created by customers require manager approval before resource dispatch.</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )
            }

            {/* Step 3: Payment (only for Pay Now flow) */}
            {
                step === 3 && createdShipment && paymentOption === 'PAY_NOW' && (
                    <div className="max-w-md mx-auto animate-in zoom-in-95 duration-300">
                        <div className="glass-card p-8 text-center space-y-6">
                            <div className="h-20 w-20 bg-indigo-100 dark:bg-indigo-500/20 rounded-full flex items-center justify-center mx-auto">
                                <CreditCard className="h-10 w-10 text-indigo-600" />
                            </div>
                            <div>
                                <h2 className="text-2xl font-bold">Complete Payment</h2>
                                <p className="text-slate-500 mt-2">Finish booking by paying the demonstration fee of ₹1.</p>
                            </div>

                            <div className="p-4 bg-slate-50 dark:bg-white/5 rounded-xl text-left space-y-2">
                                <div className="flex justify-between text-sm">
                                    <span className="text-slate-500">Ref ID</span>
                                    <span className="font-mono font-bold">{createdShipment.referenceId}</span>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span className="text-slate-500">Amount</span>
                                    <span className="font-bold">₹1.00</span>
                                </div>
                            </div>

                            <button
                                onClick={handlePayment}
                                className="w-full py-4 bg-indigo-600 text-white rounded-xl font-bold text-lg hover:bg-indigo-700 shadow-xl shadow-indigo-600/20 active:scale-95 transition-all"
                            >
                                Pay via Razorpay
                            </button>
                            <p className="text-xs text-slate-400 italic">Secure payment gateway powered by Razorpay</p>
                        </div>
                    </div>
                )
            }

            {/* Step 4: Success */}
            {
                step === 4 && (
                    <div className="max-w-md mx-auto animate-in zoom-in-95 duration-500">
                        <div className="glass-card p-8 text-center space-y-6 border-emerald-500/30">
                            <div className="h-24 w-24 bg-emerald-100 dark:bg-emerald-500/20 rounded-full flex items-center justify-center mx-auto">
                                <ReceiptText className="h-14 w-14 text-emerald-500" />
                            </div>
                            <div>
                                <h2 className="text-2xl font-black text-slate-900 dark:text-white">Booking Requested!</h2>
                                <p className="text-slate-500 mt-2">
                                    {paymentOption === 'PAY_NOW'
                                        ? "Payment verified. Your shipment is now in the manager's review queue."
                                        : "Your shipment request has been submitted with Pay Later option. Our team will review and share payment instructions."
                                    }
                                </p>
                            </div>

                            <div className="space-y-4">
                                <div className="p-6 bg-slate-50 dark:bg-white/5 rounded-2xl border border-slate-100 dark:border-white/5 text-left">
                                    <div className="flex items-center gap-3 mb-4">
                                        <div className="p-2 bg-indigo-100 text-indigo-600 rounded-lg">
                                            <Package className="h-4 w-4" />
                                        </div>
                                        <div>
                                            <h4 className="text-sm font-bold">{createdShipment?.referenceId}</h4>
                                            <span className="text-[10px] text-slate-400 uppercase font-black">Shipment Reference</span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 text-xs text-slate-500 mb-4">
                                        <div className={`h-2 w-2 rounded-full ${createdShipment?.aiCategorization?.category && createdShipment.aiCategorization.category !== 'UNKNOWN' ? 'bg-indigo-500' : 'bg-slate-300'}`} />
                                        {createdShipment?.aiCategorization?.category && createdShipment.aiCategorization.category !== 'UNKNOWN' ? (
                                            <span>AI categorized this as <span className="font-bold text-indigo-600 uppercase">{createdShipment?.aiCategorization?.category}</span></span>
                                        ) : (
                                            <span>Manual categorization pending</span>
                                        )}
                                    </div>
                                    <div className="grid grid-cols-2 gap-4 text-xs">
                                        <div>
                                            <span className="text-slate-400 block mb-1">Status</span>
                                            <span className="px-2 py-0.5 bg-amber-100 text-amber-700 rounded-full font-bold">Awaiting Approval</span>
                                        </div>
                                        <div>
                                            <span className="text-slate-400 block mb-1">Payment</span>
                                            {paymentOption === 'PAY_NOW' ? (
                                                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded-full font-bold">Verified ₹1.00</span>
                                            ) : (
                                                <span className="px-2 py-0.5 bg-amber-100 text-amber-700 rounded-full font-bold">Pay Later</span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 gap-3">
                                    <button
                                        onClick={() => navigate('/app/shipments')}
                                        className="w-full py-3 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-xl font-bold hover:opacity-90 transition-all"
                                    >
                                        Track in Shipments
                                    </button>
                                    <button
                                        onClick={() => navigate('/app/dashboard')}
                                        className="w-full py-3 text-slate-500 font-bold hover:text-slate-900 transition-all"
                                    >
                                        Back to Dashboard
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )
            }
        </div >
    )
}
