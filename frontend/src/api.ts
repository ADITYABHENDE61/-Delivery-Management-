const API = import.meta.env.VITE_API_URL || 'http://localhost:4000';
export type User = { id: string; email: string; role: 'ADMIN'|'RIDER'; riderId: string | null };
export type Order = { id:string; store_id:string; store_name?:string; rider_id:string|null; rider_name?:string; customer_lat:number; customer_lng:number; amount:string|number; status:string; created_at:string; events?:Array<{from_status:string|null;to_status:string;actor:string;created_at:string}> };
export type Rider = { id:string; name:string; latitude:number; longitude:number; is_online:boolean; active_orders:number };
export type Store = { id:string; name:string; latitude:number; longitude:number };
export const api = {
  async request<T>(path:string, token?:string, init:RequestInit={}):Promise<T> {
    const response = await fetch(`${API}${path}`, { ...init, headers: { 'Content-Type':'application/json', ...(token ? { Authorization:`Bearer ${token}` } : {}), ...init.headers } });
    const data = await response.json().catch(()=>({ error:'Server returned an unreadable response.' }));
    if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
    return data as T;
  },
  login: (email:string,password:string) => api.request<{token:string;user:User}>('/auth/login',undefined,{method:'POST',body:JSON.stringify({email,password})}),
};
