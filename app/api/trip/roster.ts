// Server-only eligibility snapshot of the three accounts already admitted to the private site.
// This never replaces the authenticated, site-specific user ID used for seat binding.
const invited = new Set(["84cd9ca6774049a19deb0175ab7ea28d78c6cc39441628012d07a7e3c8dc1963","b5c28fc47e39bca1a3092187c00c9b70bb7cf3437761fa2a75778b7b775eeef2","97569c5e86bfdeff0c3b8092b773e5ec646186cf293c7ea2adf8326dc94c0fbe"])
export async function onRoster(email:string) {
 if(!email)return false
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(email.trim().toLowerCase()))
 return invited.has(Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join(''))
}
