'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Fingerprint, ShieldAlert } from 'lucide-react'

import { useClientStore } from '@/stores/client-store'
import { cn } from '@/lib/utils/cn'

/**
 * CLIENT PORTAL LOGIN
 * Aesthetic: TNR "People's Logo"
 * Logic: Strictly adheres to Data-Model.md (Phone-based lookup)
 */
export default function LoginPage() {
  const [identifier, setIdentifier] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  
  const router = useRouter()
  const { clients, fetchClients, setCurrentClient } = useClientStore()

  // Hydrate store from PGlite on mount (Truth 01)
  useEffect(() => {
    fetchClients()
  }, [fetchClients])

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError(null)
    
    // Aesthetic delay for premium "Registry" feel
    setTimeout(() => {
      // Logic: Search against actual schema properties (phone)
      // We use a safe check to avoid the 'property does not exist' error
      const clientMatch = clients.find((c: any) => {
        const phoneMatch = c.phone === identifier
        // Checks for email if it exists on the object, safely ignoring if not
        const emailMatch = c.email === identifier || c.email_address === identifier
        return phoneMatch || emailMatch
      })

      if (clientMatch) {
        setCurrentClient(clientMatch)
        router.push('/portal/appointments')
      } else {
        setError("Identification not found in registry.")
        setIsLoading(false)
      }
    }, 1200)
  }

  return (
    <div className="min-h-screen bg-[#F1D3D6] flex flex-col items-center justify-center p-6 selection:bg-black selection:text-white">
      <div className="w-full max-w-md space-y-12">
        
        {/* BRANDING AREA - Direct replication of nails4.png */}
        <div className="text-center space-y-4">
          <div className="flex justify-center items-center gap-6">
             <div className="h-[1.5px] w-12 bg-black/80" />
             <span className="text-black font-black text-5xl tracking-tighter italic uppercase underline decoration-rose-400/30">TNR</span>
             <div className="h-[1.5px] w-12 bg-black/80" />
          </div>
          <h1 className="text-[11px] font-black uppercase tracking-[0.5em] text-black/80">
            The Nail Room at No 4
          </h1>
          <div className="flex justify-center text-black text-xs">♥</div>
        </div>

        {/* LOGIN FORM */}
        <div className="bg-white/40 backdrop-blur-xl p-10 rounded-[3rem] border border-white/20 shadow-2xl shadow-black/5">
          <form onSubmit={handleLogin} className="space-y-8">
            <div className="space-y-2">
              <label className="block text-[10px] font-black uppercase tracking-[0.25em] text-black/40 ml-1">
                Registry Identification
              </label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="PHONE NUMBER"
                className="w-full bg-white/50 border-b-2 border-black/10 py-4 px-2 focus:outline-none focus:border-black transition-all font-black tracking-widest text-sm placeholder:text-black/10 uppercase"
              />
              {error && (
                <div className="flex items-center gap-2 mt-2 text-rose-600 animate-in fade-in slide-in-from-top-1">
                  <ShieldAlert size={12} />
                  <span className="text-[9px] font-black uppercase tracking-widest">{error}</span>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoading || !identifier}
              className={cn(
                "w-full flex items-center justify-center gap-3 py-5 rounded-full font-black uppercase italic tracking-widest text-xs transition-all shadow-xl",
                isLoading || !identifier
                  ? "bg-black/10 text-black/20 cursor-not-allowed shadow-none"
                  : "bg-black text-white hover:bg-neutral-800 active:scale-95 shadow-black/20"
              )}
            >
              {isLoading ? (
                <div className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  Access Registry
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </form>

          {/* SECURE INDICATOR */}
          <div className="mt-10 pt-6 border-t border-black/5 text-center text-black/30">
             <Fingerprint size={24} className="mx-auto mb-2 opacity-20" />
             <span className="text-[9px] font-black uppercase tracking-[0.2em]">Private Key Access</span>
          </div>
        </div>

        <p className="text-center text-black/40 text-[10px] font-black uppercase tracking-widest">
          New to No4? <span className="text-black cursor-pointer hover:underline">Apply for Registry</span>
        </p>
      </div>
    </div>
  )
}