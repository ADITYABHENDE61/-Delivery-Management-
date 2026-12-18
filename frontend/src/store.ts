import { create } from 'zustand';
import type { User } from './api';
type Session = { token:string|null; user:User|null; setSession:(token:string,user:User)=>void; clear:()=>void };
const savedToken = localStorage.getItem('dispatchos-token');
const savedUser = localStorage.getItem('dispatchos-user');
export const useSession = create<Session>((set)=>({
  token:savedToken, user:savedUser ? JSON.parse(savedUser) as User : null,
  setSession:(token,user)=>{localStorage.setItem('dispatchos-token',token);localStorage.setItem('dispatchos-user',JSON.stringify(user));set({token,user});},
  clear:()=>{localStorage.removeItem('dispatchos-token');localStorage.removeItem('dispatchos-user');set({token:null,user:null});},
}));
