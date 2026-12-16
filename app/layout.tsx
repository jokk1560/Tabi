import "leaflet/dist/leaflet.css"
import "./globals.css"
import "./mobile.css"
import "./travel.css"
import "./dining.css"
import "./foodMap.css"
export const metadata={title:"旅伴手帳｜東京・富士山",description:"八天七夜，三人一起排行程、查東京交通和分帳。",robots:{index:false,follow:false},icons:{icon:"/favicon.svg",apple:"/tabi-180.png"}}
export const viewport={width:"device-width",initialScale:1,viewportFit:'cover',themeColor:'#163c60'}
export default function Layout({children}:{children:React.ReactNode}) {
 return <html lang="zh-Hant"><head>
 <link rel="manifest" href="/manifest.webmanifest" crossOrigin="use-credentials"/>
 <meta name="apple-mobile-web-app-capable" content="yes"/><meta name="mobile-web-app-capable" content="yes"/>
 <meta name="apple-mobile-web-app-title" content="旅伴手帳"/>
 <meta name="apple-mobile-web-app-status-bar-style" content="default"/>
 <link rel="apple-touch-icon" href="/tabi-180.png"/>
 </head><body>{children}</body></html>
}
