import { redirect } from 'next/navigation'

// La app vive en /kiosk (el proxy redirige a /login si no hay sesión).
export default function Home() {
  redirect('/kiosk')
}
