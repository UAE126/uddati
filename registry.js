// سجل الأدوات — المصدر الوحيد لقائمة الأدوات.
// لإضافة أداة: أنشئ مجلدها في tools/ ثم أضف عنصرًا هنا (انظر TOOL-CONTRACT.md).
var KIT_VERSION = '1.3.1';
var KIT_TOOLS = [
  {
    id: 'unit-price',
    name: 'مقارنة سعر الوحدة',
    desc: 'قارن عروض المنتج نفسه بأحجامه المختلفة، واعرف الأرخص بالدرهم.',
    color: '#0B7A75',
    path: 'tools/unit-price/index.html',
    files: ['tools/unit-price/index.html'],
    icon: '<path d="M12 3v18"/><path d="M5 7h14"/><path d="M5 7l-3 7a3 3 0 0 0 6 0z"/><path d="M19 7l-3 7a3 3 0 0 0 6 0z"/><path d="M8 21h8"/>'
  },
  {
    id: 'price-book',
    name: 'دفتر أسعاري',
    desc: 'امسح الباركود فتعرف آخر سعر دفعته وأرخص متجر، وهل العرض الحالي جيد.',
    color: '#9A3412',
    path: 'tools/price-book/index.html',
    files: ['tools/price-book/index.html', 'core/vendor/html5-qrcode.min.js'],
    icon: '<path d="M4 5v14"/><path d="M7 5v14"/><path d="M11 5v14"/><path d="M14 5v14"/><path d="M18 5v14"/><path d="M20 5v14"/>'
  },
  {
    id: 'expenses',
    name: 'مصروفاتي',
    desc: 'مصروفاتك من بطاقة أديب تصل وحدها كل صباح، مع إدخال يدوي للنقد.',
    color: '#1E5A8A',
    path: 'tools/expenses/index.html',
    files: ['tools/expenses/index.html', 'core/sync-config.js'],
    icon: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/><path d="M7 15h4"/>'
  }
];
