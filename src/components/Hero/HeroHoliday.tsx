import giftPhoto from '../../assets/Hero/fon.webp'
import spruce from '../../assets/Hero/new-year-spruce.webp'
import './HeroHoliday.scss'

export default function HeroHoliday() {
  return (
    <div className='hero-holiday'>
      <img className='hero-holiday__photo' src={giftPhoto} alt='' width='1280' height='768' />
      <span className='hero-holiday__ribbon' aria-hidden='true' />
      <span className='hero-holiday__bow' aria-hidden='true' />
      <span className='hero-holiday__tag'>С Новым<br />годом!</span>
      <img className='hero-holiday__spruce' src={spruce} alt='' width='900' height='295' />
    </div>
  )
}
