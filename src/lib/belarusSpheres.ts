import { BusinessNiche } from '../types';

export interface BelarusSphereOption {
  id: string;
  label: string;
  category: string;
  niche: BusinessNiche;
  keywords: string;
}

export const BELARUS_BUSINESS_SPHERES: BelarusSphereOption[] = [
  // 1. Автобизнес и транспорт
  {
    id: 'sto',
    label: 'СТО и автосервис',
    category: 'Автобизнес и транспорт',
    niche: 'auto_service',
    keywords: 'ремонт авто машин масло подвеска двигатель диагностика сервис гараж',
  },
  {
    id: 'tire_service',
    label: 'Шиномонтаж и правка дисков',
    category: 'Автобизнес и транспорт',
    niche: 'auto_service',
    keywords: 'колеса резина переобувка балансировка шины сезон диски',
  },
  {
    id: 'detailing_wash',
    label: 'Автомойка, детейлинг и полировка',
    category: 'Автобизнес и транспорт',
    niche: 'auto_service',
    keywords: 'мойка химчистка салона пленка керамика антикор кузов',
  },
  {
    id: 'body_repair',
    label: 'Кузовной ремонт и покраска авто',
    category: 'Автобизнес и транспорт',
    niche: 'auto_service',
    keywords: 'малярка рихтовка бампер вмятины сварка автостекол',
  },
  {
    id: 'driving_school',
    label: 'Автошкола и мотошкола',
    category: 'Автобизнес и транспорт',
    niche: 'driving_school',
    keywords: 'права категория b вождение инструктор пдд гаи курсант',
  },
  {
    id: 'car_rental',
    label: 'Прокат и аренда автомобилей',
    category: 'Автобизнес и транспорт',
    niche: 'auto_service',
    keywords: 'каршеринг бус микроавтобус аренда авто с водителем',
  },
  {
    id: 'tow_truck',
    label: 'Эвакуатор и автопомощь на дороге',
    category: 'Автобизнес и транспорт',
    niche: 'auto_service',
    keywords: 'эвакуация буксировка прикурить техпомощь трасса',
  },
  {
    id: 'auto_parts',
    label: 'Автозапчасти, разборка и автоподбор',
    category: 'Автобизнес и транспорт',
    niche: 'auto_service',
    keywords: 'детали магазин запчастей подбор авто пригон аккумулятор',
  },

  // 2. Медицина и здоровье
  {
    id: 'dentistry',
    label: 'Стоматология и ортодонтия',
    category: 'Медицина и здоровье',
    niche: 'medical_clinic',
    keywords: 'зубы имплантация брекеты кариес чистка протезирование хирург',
  },
  {
    id: 'medical_center',
    label: 'Медицинский центр и клиника',
    category: 'Медицина и здоровье',
    niche: 'medical_clinic',
    keywords: 'врач узи терапевт гинеколог кардиолог лор мрт прием анализы медцентр',
  },
  {
    id: 'vet_clinic',
    label: 'Ветеринарная клиника и зоосалон',
    category: 'Медицина и здоровье',
    niche: 'medical_clinic',
    keywords: 'ветклиника животные собаки коты прививка груминг ветеринар',
  },
  {
    id: 'med_lab',
    label: 'Медицинская лаборатория и анализы',
    category: 'Медицина и здоровье',
    niche: 'medical_clinic',
    keywords: 'кровь пцр биохимия гормоны диагностика забор анализов',
  },
  {
    id: 'optics',
    label: 'Салон оптики и проверка зрения',
    category: 'Медицина и здоровье',
    niche: 'medical_clinic',
    keywords: 'очки линзы офтальмолог оправы зрение',
  },
  {
    id: 'psychology_rehab',
    label: 'Психология, логопедия и реабилитация',
    category: 'Медицина и здоровье',
    niche: 'medical_clinic',
    keywords: 'психолог психотерапевт лфк остеопат кинезиолог центр',
  },

  // 3. Красота, уход и спорт
  {
    id: 'beauty_salon',
    label: 'Салон красоты и парикмахерская',
    category: 'Красота, уход и спорт',
    niche: 'beauty_salon',
    keywords: 'стрижка окрашивание укладка волосы визаж бьюти',
  },
  {
    id: 'barbershop',
    label: 'Барбершоп',
    category: 'Красота, уход и спорт',
    niche: 'beauty_salon',
    keywords: 'мужская стрижка борода барбер бритье',
  },
  {
    id: 'nail_brow_studio',
    label: 'Студия маникюра, педикюра и бровей',
    category: 'Красота, уход и спорт',
    niche: 'beauty_salon',
    keywords: 'ногти гель лак ресницы наращивание ламинирование бровист',
  },
  {
    id: 'cosmetology_laser',
    label: 'Косметология и лазерная эпиляция',
    category: 'Красота, уход и спорт',
    niche: 'beauty_salon',
    keywords: 'чистка лица пилинг лазер депиляция шугаринг уход',
  },
  {
    id: 'massage_spa',
    label: 'Массажный кабинет, СПА и банный комплекс',
    category: 'Красота, уход и спорт',
    niche: 'beauty_salon',
    keywords: 'массаж спа сауна баня релакс обертывание флоатинг',
  },
  {
    id: 'fitness_yoga',
    label: 'Фитнес-клуб, тренажёрный зал и студия йоги',
    category: 'Красота, уход и спорт',
    niche: 'beauty_salon',
    keywords: 'спортзал пилатес растяжка танцы бассейн бокс кроссфит тренер',
  },

  // 4. Бытовые услуги, строительство и ремонт
  {
    id: 'device_repair',
    label: 'Ремонт телефонов, ноутбуков и бытовой техники',
    category: 'Ремонт и бытовые услуги',
    niche: 'custom',
    keywords: 'сервисный центр айфон iphone стиральных машин холодильников телевизоров',
  },
  {
    id: 'cleaning',
    label: 'Клининговая компания и химчистка мебели',
    category: 'Ремонт и бытовые услуги',
    niche: 'custom',
    keywords: 'уборка квартир офисов после ремонта мытье окон диванов ковров',
  },
  {
    id: 'windows_doors_ac',
    label: 'Окна ПВХ, двери, потолки и кондиционеры',
    category: 'Ремонт и бытовые услуги',
    niche: 'custom',
    keywords: 'натяжные потолки балкон остекление монтаж сплит систем жалюзи ворота',
  },
  {
    id: 'custom_furniture',
    label: 'Кухни и корпусная мебель на заказ',
    category: 'Ремонт и бытовые услуги',
    niche: 'custom',
    keywords: 'шкафы купе гардеробные замерщик производство мебели перетяжка',
  },
  {
    id: 'renovation_plumbing',
    label: 'Ремонт квартир, сантехник и электрик',
    category: 'Ремонт и бытовые услуги',
    niche: 'custom',
    keywords: 'отделка строительство муж на час отопление водопровод бурение скважин',
  },
  {
    id: 'equipment_rental',
    label: 'Прокат строительного инструмента и спецтехники',
    category: 'Ремонт и бытовые услуги',
    niche: 'custom',
    keywords: 'экскаватор минипогрузчик манипулятор аренда инструмента бытовки',
  },

  // 5. Недвижимость, отдых и мероприятия
  {
    id: 'real_estate',
    label: 'Агентство недвижимости и посуточная аренда',
    category: 'Недвижимость и отдых',
    niche: 'custom',
    keywords: 'квартиры риэлтор продажа новостройки коммерческая загородная сутки',
  },
  {
    id: 'hotel_agro',
    label: 'Гостиница, агроусадьба и загородный комплекс',
    category: 'Недвижимость и отдых',
    niche: 'custom',
    keywords: 'отель база отдыха коттедж беседки домик бронирование баня',
  },
  {
    id: 'travel_visa',
    label: 'Турагентство и визовый центр',
    category: 'Недвижимость и отдых',
    niche: 'custom',
    keywords: 'путевки туры шенген виза море автобусные экскурсии',
  },
  {
    id: 'photo_event',
    label: 'Фотостудия, квесты и организация праздников',
    category: 'Недвижимость и отдых',
    niche: 'custom',
    keywords: 'детские праздники аниматоры лазертаг пейнтбол банкет фотограф',
  },

  // 6. Общепит, доставка и торговля
  {
    id: 'food_delivery_cafe',
    label: 'Ресторан, кафе и доставка еды',
    category: 'Доставка и торговля',
    niche: 'custom',
    keywords: 'пицца суши роллы шаурма бронь столика кейтеринг кондитерская торты',
  },
  {
    id: 'flowers_gifts',
    label: 'Цветочный магазин и доставка букетов',
    category: 'Доставка и торговля',
    niche: 'custom',
    keywords: 'цветы розы флористика шары подарки',
  },
  {
    id: 'water_ecommerce',
    label: 'Интернет-магазин и доставка воды / товаров',
    category: 'Доставка и торговля',
    niche: 'custom',
    keywords: 'маркетплейс шоурум розница опт питьевая вода зоотовары',
  },

  // 7. Образование, право и B2B
  {
    id: 'education_kids',
    label: 'Учебный центр, курсы и детская школа',
    category: 'Образование и B2B',
    niche: 'custom',
    keywords: 'английский репетитор цт программирование детский сад подготовка к школе',
  },
  {
    id: 'legal_accounting',
    label: 'Юридические и бухгалтерские услуги',
    category: 'Образование и B2B',
    niche: 'custom',
    keywords: 'адвокат юрист бухгалтер регистрация ооо ип налоги оценка',
  },
  {
    id: 'cargo_moving',
    label: 'Грузоперевозки, переезды и грузчики',
    category: 'Образование и B2B',
    niche: 'custom',
    keywords: 'вывоз строительного мусора квартирный переезд логистика доставка грузов',
  },
  {
    id: 'printing_b2b',
    label: 'Типография, реклама и B2B-производство',
    category: 'Образование и B2B',
    niche: 'custom',
    keywords: 'печать вывески полиграфия сувениры оптовая компания склад',
  },
];

export const CUSTOM_SPHERE_ID = '__custom__';

export function resolveNicheForSphereLabel(sphereLabel: string): BusinessNiche {
  const found = BELARUS_BUSINESS_SPHERES.find(
    (s) => s.label.toLowerCase() === sphereLabel.trim().toLowerCase()
  );
  if (found) return found.niche;

  const lower = sphereLabel.toLowerCase();
  if (/сто\b|автосервис|шиномонтаж|мойк|детейлинг|эвакуатор|автозапчаст|кузов/i.test(lower)) {
    return 'auto_service';
  }
  if (/автошкол|мотошкол|вожден/i.test(lower)) {
    return 'driving_school';
  }
  if (/стоматолог|клиник|медцентр|врач|вет|анализ|оптик|медиц/i.test(lower)) {
    return 'medical_clinic';
  }
  if (/салон|барбер|маникюр|бров|ресниц|косметолог|эпиляц|спа|массаж|фитнес|йог/i.test(lower)) {
    return 'beauty_salon';
  }
  return 'custom';
}
