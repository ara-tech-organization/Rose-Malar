import { Suspense, lazy, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { CmsProvider } from './cms/CmsContext'
import Header from './components/Header'
import Footer from './components/Footer'
import PageLoader from './components/PageLoader'
import CustomSections, { AnchoredSections } from './components/CustomSections'
import SectionOrder from './components/SectionOrder'
import SeoHead from './components/SeoHead'
import Home from './pages/Home'
import './App.css'

const About = lazy(() => import('./pages/About'))
const Products = lazy(() => import('./pages/Products'))
const Impact = lazy(() => import('./pages/Impact'))
const Leadership = lazy(() => import('./pages/Leadership'))
const Contact = lazy(() => import('./pages/Contact'))
const PhotoGallery = lazy(() => import('./pages/PhotoGallery'))
const MediaRoom = lazy(() => import('./pages/MediaRoom'))
const ThankYou = lazy(() => import('./pages/ThankYou'))
const AdminApp = lazy(() => import('./admin/AdminApp'))

function App() {
  const location = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  const isAdmin = location.pathname.startsWith('/admin')

  return (
    <CmsProvider>
      {!isAdmin && <SeoHead />}
      {!isAdmin && <Header />}
      <main>
        {!isAdmin && <CustomSections place="top" />}
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/about" element={<About />} />
            <Route path="/products" element={<Products />} />
            <Route path="/impact" element={<Impact />} />
            <Route path="/leadership" element={<Leadership />} />
            <Route path="/photo-gallery" element={<PhotoGallery />} />
            <Route path="/media-room" element={<MediaRoom />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/thankyou" element={<ThankYou />} />
            <Route path="/admin/*" element={<AdminApp />} />
            <Route path="*" element={<Home />} />
          </Routes>
        </Suspense>
        {!isAdmin && <AnchoredSections />}
        {!isAdmin && <SectionOrder />}
        {!isAdmin && <CustomSections place="bottom" />}
      </main>
      {!isAdmin && <Footer />}
    </CmsProvider>
  )
}

export default App
