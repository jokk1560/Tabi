export async function onRoster(email:string,hashes="") {
 const invited=new Set(hashes.split(',').map(x=>x.trim().toLowerCase()).filter(x=>/^[a-f0-9]{64}$/.test(x)))
 if(!email||invited.size!==3)return false
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(email.trim().toLowerCase()))
 return invited.has(Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join(''))
}
