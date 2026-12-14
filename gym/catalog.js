/* Vestavěná knihovna cviků. Id musí sedět s insertem v
   supabase/migrations/20261215120000_gym_core.sql. */
(function (root) {
  const MUSCLES = [
    ['hrudnik', 'Hrudník'],
    ['zada', 'Záda'],
    ['ramena', 'Ramena'],
    ['paze', 'Paže'],
    ['nohy', 'Nohy'],
    ['zadek', 'Hýždě'],
    ['lytka', 'Lýtka'],
    ['bricho', 'Břicho'],
  ];

  const CATALOG = [
    { id: '00000000-0000-4000-8000-000000000001', name: 'Bench press', muscle: 'hrudnik', secondary: ['ramena', 'paze'], equipment: 'osa', bodyweight: false, rest: 180 },
    { id: '00000000-0000-4000-8000-000000000002', name: 'Incline DB press', muscle: 'hrudnik', secondary: ['ramena', 'paze'], equipment: 'jednorucky', bodyweight: false, rest: 120 },
    { id: '00000000-0000-4000-8000-000000000003', name: 'Tlaky nad hlavou', muscle: 'ramena', secondary: ['paze'], equipment: 'osa', bodyweight: false, rest: 150 },
    { id: '00000000-0000-4000-8000-000000000004', name: 'Upažování', muscle: 'ramena', secondary: [], equipment: 'jednorucky', bodyweight: false, rest: 90 },
    { id: '00000000-0000-4000-8000-000000000005', name: 'Shyby', muscle: 'zada', secondary: ['paze'], equipment: 'vlastni vaha', bodyweight: true, rest: 150 },
    { id: '00000000-0000-4000-8000-000000000006', name: 'Přítahy v předklonu', muscle: 'zada', secondary: ['paze'], equipment: 'osa', bodyweight: false, rest: 150 },
    { id: '00000000-0000-4000-8000-000000000007', name: 'Stahování kladky', muscle: 'zada', secondary: ['paze'], equipment: 'kladka', bodyweight: false, rest: 120 },
    { id: '00000000-0000-4000-8000-000000000008', name: 'Dřep', muscle: 'nohy', secondary: ['zadek'], equipment: 'osa', bodyweight: false, rest: 180 },
    { id: '00000000-0000-4000-8000-000000000009', name: 'Rumunský mrtvý tah', muscle: 'nohy', secondary: ['zadek', 'zada'], equipment: 'osa', bodyweight: false, rest: 150 },
    { id: '00000000-0000-4000-8000-00000000000a', name: 'Mrtvý tah', muscle: 'zada', secondary: ['nohy', 'zadek'], equipment: 'osa', bodyweight: false, rest: 180 },
    { id: '00000000-0000-4000-8000-00000000000b', name: 'Leg press', muscle: 'nohy', secondary: ['zadek'], equipment: 'stroj', bodyweight: false, rest: 150 },
    { id: '00000000-0000-4000-8000-00000000000c', name: 'Výpony', muscle: 'lytka', secondary: [], equipment: 'stroj', bodyweight: false, rest: 90 },
    { id: '00000000-0000-4000-8000-00000000000d', name: 'Bicepsový zdvih', muscle: 'paze', secondary: [], equipment: 'jednorucky', bodyweight: false, rest: 90 },
    { id: '00000000-0000-4000-8000-00000000000e', name: 'Francouzský tlak', muscle: 'paze', secondary: [], equipment: 'jednorucky', bodyweight: false, rest: 90 },
    { id: '00000000-0000-4000-8000-00000000000f', name: 'Kliky', muscle: 'hrudnik', secondary: ['ramena', 'paze'], equipment: 'vlastni vaha', bodyweight: true, rest: 90 },
    { id: '00000000-0000-4000-8000-000000000010', name: 'Face pull', muscle: 'ramena', secondary: ['zada'], equipment: 'kladka', bodyweight: false, rest: 90 },
    { id: '00000000-0000-4000-8000-000000000011', name: 'Hip thrust', muscle: 'zadek', secondary: ['nohy'], equipment: 'osa', bodyweight: false, rest: 120 },
    { id: '00000000-0000-4000-8000-000000000012', name: 'Bulharský dřep', muscle: 'nohy', secondary: ['zadek'], equipment: 'jednorucky', bodyweight: false, rest: 120 },
    { id: '00000000-0000-4000-8000-000000000013', name: 'Rozpažky na kladce', muscle: 'hrudnik', secondary: ['ramena'], equipment: 'kladka', bodyweight: false, rest: 90 },
    { id: '00000000-0000-4000-8000-000000000014', name: 'Zvedání nohou', muscle: 'bricho', secondary: [], equipment: 'vlastni vaha', bodyweight: true, rest: 60 },
  ];

  function muscleLabel(key) {
    const row = MUSCLES.find((item) => item[0] === key);
    return row ? row[1] : key;
  }

  const api = { MUSCLES, CATALOG, muscleLabel };
  root.FitkoCatalog = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
