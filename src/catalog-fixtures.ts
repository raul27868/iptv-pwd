// Datos exclusivamente ficticios con forma de respuestas player_api.php.
export const XTREAM_SAMPLE={
  categories:{
    tv:[{category_id:'10',category_name:'Informativos · Demo'},{category_id:'11',category_name:'Ciencia · Demo'}],
    vod:[{category_id:'20',category_name:'Ficción · Demo'},{category_id:'21',category_name:'Documentales · Demo'}],
    series:[{category_id:'30',category_name:'Drama · Demo'},{category_id:'31',category_name:'Ciencia · Demo'}]
  },
  items:{
    tv:{
      '10':[{stream_id:1001,category_id:'10',name:'Canal Noticias Demo'},{stream_id:1002,category_id:'10',name:'Actualidad 24 Demo'}],
      '11':[{stream_id:1101,category_id:'11',name:'Laboratorio TV'}]
    },
    vod:{
      '20':[{stream_id:2001,category_id:'20',name:'El horizonte imaginario'}],
      '21':[{stream_id:2101,category_id:'21',name:'Océanos del futuro'}]
    },
    series:{
      '30':[{series_id:3001,category_id:'30',name:'La estación'}],
      '31':[{series_id:3101,category_id:'31',name:'Pequeños experimentos'}]
    }
  },
  details:{
    '3001':{episodes:{'1':[{id:'30011',episode_num:1,title:'El comienzo'},{id:'30012',episode_num:2,title:'Una nueva señal'}],'2':[{id:'30021',episode_num:1,title:'El regreso'},{id:'30022',episode_num:2,title:'Otro horizonte'}]}},
    '3101':{episodes:{'1':[{id:'31011',episode_num:1,title:'Luz'},{id:'31012',episode_num:2,title:'Sonido'},{id:'31013',episode_num:3,title:'Movimiento'}]}}
  }
} as const
