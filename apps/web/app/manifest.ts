import { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Adam Attendance',
    short_name: 'Adam Attnd',
    description: 'Adam Attendance Operations Dashboard',
    start_url: '/login', // User usually starts from login if not auth'd
    display: 'standalone',
    background_color: '#f8fafc',
    theme_color: '#4f46e5',
    icons: [
      {
        src: '/aDam.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/aDam.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  }
}
