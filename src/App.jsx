import React, { useEffect, useRef, useState } from 'react'
import { supabase } from './supabaseClient'
import { Transposer } from 'chord-transposer'
import Calendar from 'react-calendar'
import 'react-calendar/dist/Calendar.css'

import { DndContext, closestCenter, TouchSensor, MouseSensor, useSensor, useSensors } from '@dnd-kit/core'
import { arrayMove, SortableContext, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

// --- UTILIDADES ---
// Fecha en formato AAAA-MM-DD usando la hora LOCAL (no UTC).
// Antes se usaba toISOString(), que en Honduras (UTC-6) después de las 6 pm
// devolvía el día siguiente y cargaba/guardaba el plan en la fecha equivocada.
const fechaLocalISO = (d) => {
  const anio = d.getFullYear();
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
};

const transponer = (texto, cantidad) => {
  if (!texto || !cantidad) return texto;
  try { return Transposer.transpose(texto).up(cantidad).toString(); }
  catch (e) { return texto; }
};

// Iglesias disponibles. Para agregar otra, basta con añadir su nombre aquí.
const IGLESIAS = ['Monte Alegre', 'El Zapotal', 'Río Blanco'];

const quitarCorchetes = (t) => (t || '').replace(/[[\]]/g, '').trim();

// --- COMPONENTE: ITEM DE CANCIÓN ---
function ItemSortable({ c, cancionAbierta, setCancionAbierta, quitarDelSetlist, cambiarCategoria, cambiarSemitonos, modoLectura, tamanoLetra, setTamanoLetra }) {
  // En modo culto no se puede arrastrar (evita mover cantos por accidente)
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: c.id, disabled: modoLectura });
  // Los semitonos ahora se guardan en el plan (c.semitonos), así no se pierden al recargar
  const misSemitonos = c.semitonos || 0;
  const estaAbierta = cancionAbierta === c.id;

  // En modo culto, al abrir un canto la pantalla se desplaza hasta su inicio
  const refItem = useRef(null);
  const asignarRef = (nodo) => { setNodeRef(nodo); refItem.current = nodo; };
  useEffect(() => {
    if (estaAbierta && modoLectura && refItem.current) {
      refItem.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [estaAbierta, modoLectura]);

  const transponerIndividual = transponer;

  const abrirEnlace = (plataforma) => {
    const busqueda = encodeURIComponent(`${c.titulo} ${c.cantante || c.artista || ''}`);
    const url = plataforma === 'spotify' 
      ? `https://open.spotify.com/search/${busqueda}` 
      : `https://www.youtube.com/results?search_query=${busqueda}`;
    window.open(url, '_blank');
  };

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 1000 : 1,
    opacity: isDragging ? 0.6 : 1,
    scale: isDragging ? '1.02' : '1',
    marginBottom: '8px',
    borderRadius: '8px',
    border: isDragging ? '2px solid #4da6ff' : '1px solid #333',
    backgroundColor: '#111',
    width: '100%',
    boxSizing: 'border-box',
    touchAction: isDragging ? 'none' : 'pan-y'
  };

  return (
    <div ref={asignarRef} style={{...style, scrollMarginTop: '10px'}}>
      <div 
        style={estaAbierta ? estilos.headerActivo : estilos.headerNormal} 
        {...attributes} 
        {...listeners}
        onClick={(e) => { if (!isDragging) setCancionAbierta(estaAbierta ? null : c.id); }}
      >
        <div style={estilos.infoCuerpo}>
          {!modoLectura && <span style={estilos.manubrio}>☰</span>}
          <div style={{flex: 1}}>
                <div style={{fontSize: '0.85rem', color: '#fff', fontWeight: 'bold'}}>
                    {c.categoria && <span style={estilos.tag}>{c.categoria}</span>} {c.titulo} 
                </div>
                <div style={{fontSize: '0.7rem', color: '#4da6ff', display: 'flex', alignItems: 'center', gap: '15px', marginTop: '6px'}}>
                    <span>Tono: {transponerIndividual(c.tono || c.key, misSemitonos)} | 🎤 {c.cantante || c.artista || 'Voz'}</span>
                    <div style={{display: 'flex', gap: '18px', alignItems: 'center'}} onClick={(e) => e.stopPropagation()}>
                        <img 
                            src="https://upload.wikimedia.org/wikipedia/commons/1/19/Spotify_logo_without_text.svg" 
                            alt="Spotify"
                            onClick={() => abrirEnlace('spotify')} 
                            style={{cursor:'pointer', height: '18px', width: 'auto'}} 
                        />
                        <img 
                            src="https://upload.wikimedia.org/wikipedia/commons/0/09/YouTube_full-color_icon_%282017%29.svg" 
                            alt="YouTube"
                            onClick={() => abrirEnlace('youtube')} 
                            style={{cursor:'pointer', height: '14px', width: 'auto'}} 
                        />
                    </div>
                </div>
          </div>
        </div>
        {!modoLectura && (
            <div style={{display: 'flex', gap: '5px', alignItems: 'center'}} onClick={(e) => e.stopPropagation()}>
                <select value={c.categoria || ""} onChange={(e) => cambiarCategoria(c.id, e.target.value)} style={estilos.miniSelect}>
                    <option value="">Tipo...</option>
                    {["Bienvenida", "Alabanza", "Adoración", "Ofrenda", "Despedida"].map(cat => <option key={cat} value={cat}>{cat}</option>)}
                </select>
                <button onClick={() => quitarDelSetlist(c.id)} style={estilos.btnX}>×</button>
            </div>
        )}
      </div>

      {estaAbierta && (
        <div style={estilos.contenido}>
          <div style={estilos.controlesLetra} onClick={(e) => e.stopPropagation()}>
            <div style={estilos.grupoControl}>
                <button onClick={() => cambiarSemitonos(c.id, misSemitonos - 1)} style={estilos.btnT}>-</button>
                <span style={{color: '#fff', fontSize:'0.8rem', minWidth:'20px', textAlign:'center'}}>{misSemitonos}</span>
                <button onClick={() => cambiarSemitonos(c.id, misSemitonos + 1)} style={estilos.btnT}>+</button>
            </div>
            <div style={estilos.grupoControl}>
                <button onClick={() => setTamanoLetra(s => Math.max(10, s - 2))} style={estilos.btnT}>A-</button>
                <button onClick={() => setTamanoLetra(s => Math.min(40, s + 2))} style={estilos.btnT}>A+</button>
            </div>
          </div>
          <pre style={{...estilos.letraPre, fontSize: `${tamanoLetra}px`}}>
            {transponerIndividual(c.letra || c.lyrics, misSemitonos)}
          </pre>
        </div>
      )}
    </div>
  );
}

// --- APP PRINCIPAL ---
export default function App() {
  const [pantalla, setPantalla] = useState('inicio');

  // Iglesia de este celular (se elige una vez y se recuerda)
  const [iglesia, setIglesia] = useState(() => {
    try { const g = localStorage.getItem('iglesia'); return IGLESIAS.includes(g) ? g : null; } catch { return null; }
  });
  const [elegirIglesia, setElegirIglesia] = useState(false);
  const seleccionarIglesia = (nombre) => {
    setIglesia(nombre);
    setElegirIglesia(false);
    try { localStorage.setItem('iglesia', nombre); } catch { /* sin almacenamiento */ }
  };
  const [fecha, setFecha] = useState(new Date());
  const [director, setDirector] = useState("");
  const [canciones, setCanciones] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [cancionAbierta, setCancionAbierta] = useState(null);
  const [setlist, setSetlist] = useState([]);
  const [filtroTipo, setFiltroTipo] = useState('Alabanza');
  const [planContraido, setPlanContraido] = useState(false);
  const [textoReflexion, setTextoReflexion] = useState('');

  // Tamaño de letra compartido por todos los cantos y recordado en el celular
  const [tamanoLetra, setTamanoLetra] = useState(() => {
    try { return Number(localStorage.getItem('tamanoLetra')) || 16; } catch { return 16; }
  });
  useEffect(() => {
    try { localStorage.setItem('tamanoLetra', String(tamanoLetra)); } catch { /* sin almacenamiento */ }
  }, [tamanoLetra]);

  // --- MODO CULTO: pantalla siempre encendida ---
  useEffect(() => {
    if (pantalla !== 'ensayo' || !('wakeLock' in navigator)) return;
    let candado = null;
    let activo = true;
    const pedir = async () => {
      try {
        const nuevo = await navigator.wakeLock.request('screen');
        if (activo) candado = nuevo; else nuevo.release().catch(() => {});
      } catch { /* el navegador no lo permitió */ }
    };
    pedir();
    // El celular suelta el bloqueo si cambias de app; se vuelve a pedir al regresar
    const alVolver = () => { if (document.visibilityState === 'visible' && activo) pedir(); };
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      activo = false;
      document.removeEventListener('visibilitychange', alVolver);
      if (candado) candado.release().catch(() => {});
    };
  }, [pantalla]);

  // --- MODO CULTO: pantalla completa ---
  const puedePantallaCompleta = typeof document !== 'undefined' && !!document.documentElement.requestFullscreen;
  const [enPantallaCompleta, setEnPantallaCompleta] = useState(false);
  useEffect(() => {
    const alCambiar = () => setEnPantallaCompleta(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', alCambiar);
    return () => document.removeEventListener('fullscreenchange', alCambiar);
  }, []);
  useEffect(() => {
    if (pantalla !== 'ensayo' && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, [pantalla]);
  const alternarPantallaCompleta = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen().catch(() => {});
  };

  // --- MODO CULTO: anterior / siguiente ---
  const indiceAbierto = setlist.findIndex(c => c.id === cancionAbierta);
  const irACancion = (i) => {
    if (i >= 0 && i < setlist.length) setCancionAbierta(setlist[i].id);
  };

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 10 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 500, tolerance: 15 } })
  );

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (active.id !== over?.id) {
      setSetlist((items) => {
        const oldIndex = items.findIndex((i) => i.id === active.id);
        const newIndex = items.findIndex((i) => i.id === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  const cargarBiblioteca = async () => {
    const { data, error } = await supabase.from('CANCIONES').select('*').order('titulo', { ascending: true });
    if (error) {
      alert("⚠️ No se pudo cargar la biblioteca de cantos. Revisa tu conexión a internet.");
      return;
    }
    if (data) setCanciones(data.map((c, i) => ({ ...c, id: c.id ?? `lib-${i}` })));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { cargarBiblioteca(); }, []);

  // --- BIBLIOTECA: agregar / editar cantos ---
  const [editorCanto, setEditorCanto] = useState(null); // null = cerrado
  const [guardandoCanto, setGuardandoCanto] = useState(false);
  const abrirEditor = (c) => {
    if (c && typeof c.id !== 'number') {
      alert("Para editar cantos primero hay que actualizar la base de datos (el código SQL).");
      return;
    }
    setEditorCanto(c ? {
      id: c.id,
      titulo: c.titulo || '',
      tono: quitarCorchetes(c.tono || c.key),
      artista: c.artista || c.cantante || '',
      tipo: c.tipo || 'Alabanza',
      bmp: c.bmp ?? '',
      letra: c.letra || c.lyrics || ''
    } : { id: null, titulo: '', tono: '', artista: '', tipo: filtroTipo, bmp: '', letra: '' });
  };
  const guardarCanto = async () => {
    const f = editorCanto;
    if (!f.titulo.trim()) { alert("Escribe el título del canto"); return; }
    const fila = {
      titulo: f.titulo.trim().toUpperCase(),
      tono: f.tono.trim() ? `[${quitarCorchetes(f.tono)}]` : '',
      artista: f.artista.trim(),
      tipo: f.tipo,
      bmp: f.bmp === '' || isNaN(Number(f.bmp)) ? null : Number(f.bmp),
      letra: f.letra
    };
    setGuardandoCanto(true);
    const consulta = f.id != null
      ? supabase.from('CANCIONES').update(fila).eq('id', f.id).select()
      : supabase.from('CANCIONES').insert(fila).select();
    const { data, error } = await consulta;
    setGuardandoCanto(false);
    if (error || !data || data.length === 0) {
      const repetido = error && (error.code === '23505' || /duplicate/i.test(error.message || ''));
      alert(repetido
        ? "❌ Ya existe un canto con el mismo título, tono y letra."
        : "❌ No se pudo guardar el canto. Revisa tu conexión a internet e inténtalo de nuevo.");
      return;
    }
    setEditorCanto(null);
    await cargarBiblioteca();
    mostrarAviso(f.id != null ? `✅ "${fila.titulo}" actualizado` : `✅ "${fila.titulo}" agregado a la biblioteca`);
  };

  useEffect(() => {
    if (!iglesia) return;
    let cancelado = false; // evita que una respuesta vieja pise la fecha que se eligió después
    const cargarPlan = async () => {
      const fechaISO = fechaLocalISO(fecha);
      const { data, error } = await supabase.from('planes_culto').select('*').eq('iglesia', iglesia).eq('fecha', fechaISO).maybeSingle();
      if (cancelado) return;
      if (error) {
        alert("⚠️ No se pudo cargar el plan de este día. Revisa tu conexión a internet.");
        return;
      }
      if (data && data.canciones) {
        setDirector(data.director || ""); setSetlist(data.canciones);
      } else {
        setDirector(""); setSetlist([]);
      }
    };
    cargarPlan();
    return () => { cancelado = true; };
  }, [fecha, iglesia]);

  // lista: qué canciones guardar (por defecto el plan actual)
  // silencioso: true = sin ventana emergente si sale bien (se usa en el modo culto)
  const guardarPlan = async (lista = setlist, silencioso = false) => {
    const fechaISO = fechaLocalISO(fecha);
    const { error } = await supabase.from('planes_culto').upsert({
      iglesia, fecha: fechaISO, director, canciones: lista
    }, { onConflict: 'iglesia,fecha' });
    if (error) {
      alert("❌ No se pudo guardar. Revisa tu conexión a internet e inténtalo de nuevo.");
      return false;
    }
    if (!silencioso) alert("✅ Sincronizado");
    return true;
  };

  // --- MODO CULTO: agregar canto de última hora ---
  const [buscadorCulto, setBuscadorCulto] = useState(false);
  const [busquedaCulto, setBusquedaCulto] = useState('');
  const [aviso, setAviso] = useState('');
  const mostrarAviso = (texto) => {
    setAviso(texto);
    setTimeout(() => setAviso(''), 2500);
  };
  const agregarUltimaHora = async (cancion) => {
    const nueva = { ...cancion, id: `set-${Date.now()}-${Math.random()}`, categoria: '' };
    // Se coloca justo después del canto abierto; si no hay ninguno abierto, al final
    const posicion = indiceAbierto >= 0 ? indiceAbierto + 1 : setlist.length;
    const nuevaLista = [...setlist.slice(0, posicion), nueva, ...setlist.slice(posicion)];
    setSetlist(nuevaLista);
    setBuscadorCulto(false);
    setBusquedaCulto('');
    const ok = await guardarPlan(nuevaLista, true);
    if (ok) mostrarAviso(`✅ "${cancion.titulo}" agregado al plan`);
  };

  const borrarPlan = async () => {
    // NOTA: esta clave solo evita borrados por accidente. La protección real
    // se configura en Supabase (permisos / inicio de sesión).
    const password = window.prompt("Introduce clave para borrar:");
    if (password === null) return; // canceló
    if (password !== "1234") { alert("Clave incorrecta"); return; }
    const fechaISO = fechaLocalISO(fecha);
    const { error } = await supabase.from('planes_culto').delete().eq('iglesia', iglesia).eq('fecha', fechaISO);
    if (error) {
      alert("❌ No se pudo borrar. Revisa tu conexión a internet e inténtalo de nuevo.");
      return;
    }
    setSetlist([]); setDirector(""); alert("🗑️ Borrado");
  };

  // --- FUNCIÓN DE REFLEXIÓN MEJORADA ---
  const cargarReflexion = async () => {
    setTextoReflexion("Buscando una palabra para hoy...");
    setPantalla('reflexion');
    
    const versiculos = [
      { v: "Alzaré mis ojos a los montes; ¿De dónde vendrá mi socorro? Mi socorro viene de Jehová, Que hizo los cielos y la tierra.", c: "Salmos 121:1-2" },
      { v: "Todo lo puedo en Cristo que me fortalece.", c: "Filipenses 4:13" },
      { v: "Jehová es mi pastor; nada me faltará.", c: "Salmos 23:1" },
      { v: "Mira que te mando que te esfuerces y seas valiente; no temas ni desmayes, porque Jehová tu Dios estará contigo en dondequiera que vayas.", c: "Josué 1:9" },
      { v: "No temas, porque yo estoy contigo; no desmayes, porque yo soy tu Dios que te esfuerzo; siempre te ayudaré, siempre te sustentaré con la diestra de mi justicia.", c: "Isaías 41:10" },
      { v: "Vengan a mí todos ustedes que están cansados y agobiados, y yo les daré descanso.", c: "Mateo 11:28" },
      { v: "El Señor es mi luz y mi salvación; ¿a quién temeré? El Señor es el baluarte de mi vida; ¿de quién he de atemorizarme?", c: "Salmos 27:1" }
    ];

    setTimeout(() => {
      const aleatorio = versiculos[Math.floor(Math.random() * versiculos.length)];
      setTextoReflexion(`📖 PALABRA DEL DÍA\n\n"${aleatorio.v}"\n\n— ${aleatorio.c}`);
    }, 500);
  };

  // PANTALLA INICIO
  if (pantalla === 'inicio') {
    return (
      <div style={estilos.fondoInicio}>
        <div style={estilos.overlay}>
           <div style={estilos.contenedorInicio}>
              <h1 style={estilos.logoLetraDinamica}>ITED</h1>
              <div style={estilos.marcoLogoLibre}>
                <img src="https://raw.githubusercontent.com/JC100HN/ODRE-NUEVO/main/src/assets/logo%20odre%20nuevo%202.png" alt="logo" style={estilos.imgLogoFull} />
              </div>
              {(!iglesia || elegirIglesia) ? (
                <>
                  <h2 style={{...estilos.subLogoDinamico, fontSize: '1rem', letterSpacing: '2px', marginBottom: '20px'}}>¿De qué iglesia eres?</h2>
                  <div style={estilos.gridMenu}>
                    {IGLESIAS.map(nombre => (
                      <button key={nombre} onClick={() => seleccionarIglesia(nombre)}
                        style={{...estilos.btnMenu, ...(nombre === iglesia ? {} : {background: 'rgba(255,255,255,0.08)', color: '#fff', border: '1px solid #4da6ff'})}}>
                        ⛪ ITED {nombre.toUpperCase()}
                      </button>
                    ))}
                    {iglesia && (
                      <button onClick={() => setElegirIglesia(false)} style={{...estilos.btnRegresar, marginTop: '5px'}}>Cancelar</button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <button onClick={() => setElegirIglesia(true)} style={estilos.btnIglesia} title="Cambiar iglesia">
                    {iglesia.toUpperCase()} <span style={{fontSize: '0.8rem', color: '#4da6ff'}}>▾</span>
                  </button>
                  <div style={estilos.gridMenu}>
                     <button onClick={() => setPantalla('preparar')} style={estilos.btnMenu}>📝 Preparar Plan</button>
                     <button onClick={() => setPantalla('ensayo')} style={estilos.btnMenu}>📖 Empezar Culto</button>
                     <button onClick={cargarReflexion} style={{...estilos.btnMenu, background: '#10b981', color: '#fff'}}>✨ Reflexión Diaria</button>
                  </div>
                </>
              )}
           </div>
        </div>
      </div>
    );
  }

  return (
    <div style={estilos.fondo}>
      <div style={estilos.overlayFijo}></div>
      <div style={{...estilos.contenedor, maxWidth: pantalla === 'ensayo' ? '1200px' : '720px'}}>
        
        <div style={estilos.navTop}>
           <button onClick={() => setPantalla('inicio')} style={estilos.btnRegresar}>← Inicio</button>
           <div style={{display: 'flex', alignItems: 'center', gap: '10px'}}>
             <h2 style={estilos.logo}>🎸 {pantalla === 'ensayo' ? 'CULTO' : pantalla.toUpperCase()}</h2>
             {pantalla === 'preparar' && (
               <button onClick={() => setPantalla('ensayo')} style={estilos.btnIrCulto}>▶ Ir al culto</button>
             )}
             {pantalla === 'ensayo' && (
               <button onClick={() => setPantalla('preparar')} style={estilos.btnRegresar} title="Editar plan">✏️</button>
             )}
             {pantalla === 'ensayo' && puedePantallaCompleta && (
               <button onClick={alternarPantallaCompleta} style={estilos.btnRegresar} title="Pantalla completa">
                 {enPantallaCompleta ? '🗗' : '⛶'}
               </button>
             )}
           </div>
        </div>

        {pantalla === 'reflexion' && (
          <div style={estilos.cajaTextoBiblia}>
             <pre style={{whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: '1.2rem'}}>{textoReflexion}</pre>
             <button onClick={() => setPantalla('inicio')} style={{...estilos.btnEnsayoAccion, marginTop: '20px'}}>VOLVER</button>
          </div>
        )}

        {pantalla === 'preparar' && (
          <div style={{position:'relative'}}>
            <div style={estilos.cajaCalendario}>
                <Calendar onChange={setFecha} value={fecha} className="custom-calendar" />
                <input type="text" placeholder="¿Quién dirige?" value={director} onChange={(e) => setDirector(e.target.value)} style={estilos.inputDir} />
            </div>
            <div style={estilos.headerPlan}>
                <h4 onClick={() => setPlanContraido(!planContraido)} style={{cursor:'pointer'}}>PLAN {planContraido ? '[+]' : '[-]'}</h4>
                <div style={{display:'flex', gap:'5px'}}>
                   <button onClick={() => {
                     const dia = fecha.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase();
                     let msj = `🎸 *ORDEN DE CULTO - ITED ${(iglesia || '').toUpperCase()}*\n`;
                     msj += `📅 *${dia}*\n`;
                     msj += `👤 *Dirige:* ${director}\n\n`;

                     const categorias = ["Bienvenida", "Alabanza", "Adoración", "Ofrenda", "Despedida"];
                     categorias.forEach(cat => {
                       const cancionesDeCat = setlist.filter(c => c.categoria === cat);
                       if (cancionesDeCat.length > 0) {
                         msj += `*${cat.toUpperCase()}:*\n`;
                         cancionesDeCat.forEach(c => {
                           const tonoFinal = transponer(c.tono || c.key, c.semitonos);
                           msj += ` · ${(c.titulo || '').toUpperCase()}${tonoFinal ? ` (${tonoFinal})` : ''}\n`;
                         });
                         msj += `\n`;
                       }
                     });

                     window.open(`https://wa.me/?text=${encodeURIComponent(msj.trim())}`, '_blank');
                   }} style={estilos.btnWA}>📲</button>
                   <button onClick={borrarPlan} style={estilos.btnBorrar}>🗑️</button>
                   <button onClick={() => guardarPlan()} style={estilos.btnMiniG}>💾 GUARDAR</button>
                </div>
            </div>
          </div>
        )}

        {((pantalla === 'preparar' && !planContraido) || pantalla === 'ensayo') && pantalla !== 'reflexion' && (
            <div style={estilos.areaPlan}>
                {pantalla === 'ensayo' && <div style={{color: '#4da6ff', fontSize: '0.8rem', marginBottom: '10px', fontWeight: 'bold'}}>PERSONA QUE DIRIGE: {director || 'No asignado'}</div>}
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                  <SortableContext items={setlist.map(i => i.id)} strategy={verticalListSortingStrategy}>
                    {setlist.map(c => (
                        <ItemSortable key={c.id} c={c} cancionAbierta={cancionAbierta} setCancionAbierta={setCancionAbierta}
                            modoLectura={pantalla === 'ensayo'}
                            tamanoLetra={tamanoLetra} setTamanoLetra={setTamanoLetra}
                            cambiarCategoria={(id, cat) => setSetlist(setlist.map(item => item.id === id ? { ...item, categoria: cat } : item))}
                            cambiarSemitonos={(id, n) => setSetlist(setlist.map(item => item.id === id ? { ...item, semitonos: n } : item))}
                            quitarDelSetlist={(id) => setSetlist(setlist.filter(x => x.id !== id))} 
                        />
                    ))}
                  </SortableContext>
                </DndContext>
                {setlist.length === 0 && <div style={{textAlign:'center', padding:'20px', color:'#555'}}>No hay canciones en el plan</div>}
                {pantalla === 'ensayo' && (
                  <button onClick={() => setBuscadorCulto(true)} style={estilos.btnAgregarCulto}>+ Agregar canto</button>
                )}
            </div>
        )}

        {/* Buscador para agregar un canto de última hora desde el modo culto */}
        {pantalla === 'ensayo' && buscadorCulto && (
          <div style={estilos.fondoModal} onClick={() => setBuscadorCulto(false)}>
            <div style={estilos.modal} onClick={(e) => e.stopPropagation()}>
              <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px'}}>
                <span style={{color: '#4da6ff', fontWeight: 'bold'}}>Agregar canto de última hora</span>
                <button onClick={() => setBuscadorCulto(false)} style={estilos.btnX}>×</button>
              </div>
              <div style={{color: '#888', fontSize: '0.75rem', marginBottom: '10px'}}>
                {indiceAbierto >= 0
                  ? `Se agregará después de "${setlist[indiceAbierto].titulo}"`
                  : 'Se agregará al final del plan'}
              </div>
              <input
                type="text" autoFocus placeholder="🔍 Buscar canto..."
                value={busquedaCulto} onChange={(e) => setBusquedaCulto(e.target.value)}
                style={estilos.search}
              />
              <div style={{overflowY: 'auto', flex: 1}}>
                {canciones
                  .filter(c => (c.titulo || '').toLowerCase().includes(busquedaCulto.toLowerCase()))
                  .map(c => (
                    <div key={c.id} style={estilos.itemRepo} onClick={() => agregarUltimaHora(c)}>
                      <div style={{flex: 1}}>
                        <div style={{fontSize: '0.9rem', fontWeight: 'bold'}}>{c.titulo}</div>
                        <div style={{fontSize: '0.7rem', color: '#888'}}>{c.tipo || 'Alabanza'} · {c.cantante || c.artista || 'Voz'}</div>
                      </div>
                      <span style={{...estilos.btnP, width: '36px', height: '36px', fontSize: '1.4rem'}}>+</span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}

        {/* Formulario para agregar o editar un canto de la biblioteca */}
        {editorCanto && (
          <div style={estilos.fondoModal}>
            <div style={{...estilos.modal, height: '92vh', maxWidth: '720px', gap: '10px'}}>
              <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                <span style={{color: '#4da6ff', fontWeight: 'bold'}}>{editorCanto.id != null ? '✏️ Editar canto' : '+ Nuevo canto'}</span>
                <button onClick={() => setEditorCanto(null)} style={estilos.btnX}>×</button>
              </div>
              <input placeholder="Título" value={editorCanto.titulo}
                onChange={(e) => setEditorCanto({...editorCanto, titulo: e.target.value})} style={estilos.campo} />
              <div style={{display: 'flex', gap: '8px'}}>
                <input placeholder="Tono (ej. G, Am)" value={editorCanto.tono}
                  onChange={(e) => setEditorCanto({...editorCanto, tono: e.target.value})} style={{...estilos.campo, flex: 1}} />
                <input placeholder="BPM" inputMode="numeric" value={editorCanto.bmp}
                  onChange={(e) => setEditorCanto({...editorCanto, bmp: e.target.value})} style={{...estilos.campo, width: '80px'}} />
                <select value={editorCanto.tipo} onChange={(e) => setEditorCanto({...editorCanto, tipo: e.target.value})} style={{...estilos.campo, flex: 1}}>
                  <option value="Alabanza">Alabanza</option>
                  <option value="Adoración">Adoración</option>
                </select>
              </div>
              <input placeholder="Artista" value={editorCanto.artista}
                onChange={(e) => setEditorCanto({...editorCanto, artista: e.target.value})} style={estilos.campo} />
              <textarea placeholder="Letra con acordes..." value={editorCanto.letra}
                onChange={(e) => setEditorCanto({...editorCanto, letra: e.target.value})}
                style={{...estilos.campo, flex: 1, fontFamily: 'monospace', resize: 'none', lineHeight: '1.5'}} />
              <div style={{display: 'flex', gap: '8px'}}>
                <button onClick={() => setEditorCanto(null)} style={{...estilos.btnRegresar, flex: 1}}>Cancelar</button>
                <button onClick={guardarCanto} disabled={guardandoCanto} style={{...estilos.btnMiniG, flex: 2, fontSize: '0.95rem', opacity: guardandoCanto ? 0.6 : 1}}>
                  {guardandoCanto ? 'Guardando...' : '💾 Guardar canto'}
                </button>
              </div>
            </div>
          </div>
        )}

        {aviso && <div style={estilos.aviso}>{aviso}</div>}

        {pantalla === 'ensayo' && setlist.length > 0 && (
          <div style={estilos.barraCulto}>
            <button
              onClick={() => irACancion(indiceAbierto - 1)}
              disabled={indiceAbierto <= 0}
              style={{...estilos.btnBarra, opacity: indiceAbierto <= 0 ? 0.35 : 1}}
            >◀ Anterior</button>
            <span style={{color: '#fff', fontSize: '0.85rem', fontWeight: 'bold', minWidth: '60px', textAlign: 'center'}}>
              {indiceAbierto >= 0 ? `${indiceAbierto + 1} / ${setlist.length}` : `${setlist.length} cantos`}
            </span>
            <button
              onClick={() => irACancion(indiceAbierto + 1)}
              disabled={indiceAbierto >= setlist.length - 1}
              style={{...estilos.btnBarra, opacity: indiceAbierto >= setlist.length - 1 ? 0.35 : 1}}
            >{indiceAbierto < 0 ? 'Empezar ▶' : 'Siguiente ▶'}</button>
          </div>
        )}

        {pantalla === 'preparar' && (
          <div style={{position:'relative'}}>
            <div style={estilos.divisor}>BIBLIOTECA</div>
            <button onClick={() => abrirEditor(null)} style={{...estilos.btnAgregarCulto, marginTop: 0, marginBottom: '10px'}}>+ Nuevo canto</button>
            <input type="text" placeholder="🔍 Buscar canto..." value={busqueda} onChange={(e) => setBusqueda(e.target.value)} style={estilos.search} />
            <div style={estilos.tabs}>
                {['Alabanza', 'Adoración'].map(t => (
                    <button key={t} onClick={() => setFiltroTipo(t)} style={filtroTipo === t ? estilos.tabActiva : estilos.tabInactiva}>{t}</button>
                ))}
            </div>
            {canciones.filter(c => (c.titulo || '').toLowerCase().includes(busqueda.toLowerCase())).filter(c => (c.tipo || 'Alabanza') === filtroTipo).map(c => (
              <div key={c.id} style={estilos.itemRepo}>
                <div style={{flex: 1}}>
                  <div style={{fontSize: '0.85rem', fontWeight: 'bold'}}>{c.titulo}</div>
                  <div style={{fontSize: '0.65rem', color: '#888'}}>{c.cantante || c.artista || 'Voz'}</div>
                </div>
                <div style={{display: 'flex', gap: '8px', alignItems: 'center'}}>
                  <button onClick={() => abrirEditor(c)} style={estilos.btnEditar} title="Editar canto">✏️</button>
                  <button onClick={() => setSetlist([...setlist, {...c, id: `set-${Date.now()}-${Math.random()}`, categoria: ''}])} style={estilos.btnP}>+</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <style>{`
        .custom-calendar { width: 100% !important; border: none !important; color: black !important; border-radius: 10px; overflow: hidden; }
        .react-calendar__tile { color: black !important; padding: 10px 5px !important; font-size: 0.8rem; }
        .react-calendar__navigation button { color: black !important; font-weight: bold; }
        .react-calendar__tile--active { color: white !important; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-thumb { background: #333; border-radius: 10px; }
      `}</style>
    </div>
  )
}

const estilos = {
  fondoInicio: { 
    backgroundImage: 'url("https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&q=80&w=1000")', 
    backgroundSize: 'cover', backgroundPosition: 'center', height: '100vh', width: '100vw', position: 'fixed', top: 0, left: 0, zIndex: 1000
  },
  overlay: { backgroundColor: 'rgba(0,0,0,0.85)', height: '100%', width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center' },
  overlayFijo: { backgroundColor: 'rgba(0,0,0,0.92)', height: '100%', width: '100%', position: 'fixed', top: 0, left: 0, zIndex: -1 },
  fondo: { 
    backgroundImage: 'url("https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&q=80&w=1000")', 
    backgroundSize: 'cover', backgroundPosition: 'center', backgroundAttachment: 'fixed',
    color: '#fff', minHeight: '100vh', width: '100%', padding: '10px', boxSizing: 'border-box', 
    display: 'flex', flexDirection: 'column', alignItems: 'center', overflowY: 'auto' 
  },
  contenedorInicio: { textAlign: 'center', width: '85%', maxWidth: '380px' },
  logoLetraDinamica: { color: '#4da6ff', fontSize: '4.5rem', fontWeight: '950', margin: 0, textShadow: '0px 0px 15px rgba(77, 166, 255, 0.4)', letterSpacing: '2px' },
  subLogoDinamico: { color: '#fff', fontSize: '1.4rem', fontWeight: '800', letterSpacing: '5px', marginBottom: '35px', textTransform: 'uppercase' },
  marcoLogoLibre: { width: '100%', maxWidth: '220px', margin: '5px auto', display: 'flex', justifyContent: 'center', alignItems: 'center' },
  imgLogoFull: { width: '100%', height: 'auto', objectFit: 'contain' },
  gridMenu: { display: 'grid', gap: '15px' },
  btnMenu: { padding: '18px', borderRadius: '15px', border: 'none', background: '#4da6ff', color: '#000', fontWeight: 'bold', fontSize: '1rem', cursor: 'pointer' },
  contenedor: { width: '100%', maxWidth: '450px', boxSizing: 'border-box', paddingBottom: '100px', zIndex: 1 },
  barraCulto: { position: 'fixed', bottom: 0, left: 0, right: 0, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', padding: '12px 10px calc(12px + env(safe-area-inset-bottom))', background: 'rgba(5,5,5,0.95)', borderTop: '1px solid #1e3a8a', zIndex: 50 },
  btnIglesia: { background: 'none', border: 'none', color: '#fff', fontSize: '1.4rem', fontWeight: '800', letterSpacing: '5px', marginBottom: '35px', padding: '5px 10px', cursor: 'pointer' },
  btnEditar: { background: '#222', border: '1px solid #333', width: '40px', height: '40px', borderRadius: '50%', fontSize: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 },
  campo: { padding: '12px', background: '#151515', border: '1px solid #333', color: '#fff', borderRadius: '10px', fontSize: '16px', boxSizing: 'border-box', width: '100%' },
  btnIrCulto: { background: '#10b981', color: '#fff', border: 'none', padding: '10px 14px', borderRadius: '12px', fontSize: '0.85rem', fontWeight: 'bold' },
  btnAgregarCulto: { width: '100%', padding: '14px', marginTop: '6px', background: 'transparent', color: '#4da6ff', border: '2px dashed #1e3a8a', borderRadius: '10px', fontWeight: 'bold', fontSize: '0.95rem' },
  fondoModal: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', zIndex: 100, display: 'flex', justifyContent: 'center', alignItems: 'flex-end' },
  modal: { width: '100%', maxWidth: '600px', height: '80vh', background: '#0b0b0b', borderTop: '2px solid #1e3a8a', borderRadius: '16px 16px 0 0', padding: '16px 16px calc(16px + env(safe-area-inset-bottom))', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' },
  aviso: { position: 'fixed', top: '15px', left: '50%', transform: 'translateX(-50%)', background: '#10b981', color: '#fff', padding: '12px 18px', borderRadius: '12px', fontWeight: 'bold', fontSize: '0.9rem', zIndex: 200, boxShadow: '0 4px 20px rgba(0,0,0,0.5)', maxWidth: '90vw', textAlign: 'center' },
  btnBarra: { flex: 1, maxWidth: '170px', padding: '14px 10px', background: '#1e3a8a', color: '#fff', border: 'none', borderRadius: '12px', fontWeight: 'bold', fontSize: '0.95rem' },
  navTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', width: '100%', padding: '10px 0', borderBottom: '1px solid rgba(255,255,255,0.1)' },
  logo: { color: '#4da6ff', margin: 0, fontSize: '1.1rem', fontWeight: 'bold' },
  btnRegresar: { background: '#222', color: '#fff', border: '1px solid #444', padding: '10px 15px', borderRadius: '12px', fontSize: '0.85rem' },
  cajaCalendario: { background: '#fff', padding: '10px', borderRadius: '15px', marginBottom: '15px', width: '100%', boxSizing: 'border-box' },
  inputDir: { width: '100%', padding: '14px', marginTop: '10px', borderRadius: '8px', border: '2px solid #3b82f6', background: '#f0f0f0', textAlign: 'center', fontWeight: 'bold', fontSize: '1rem', color: '#000', boxSizing: 'border-box' },
  headerPlan: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#4da6ff', marginBottom: '10px', padding: '0 5px', fontSize: '0.9rem' },
  btnMiniG: { background: '#10b981', color: 'white', padding: '10px 15px', borderRadius: '8px', border: 'none', fontSize: '0.75rem', fontWeight: 'bold' },
  btnWA: { background: '#25D366', color: 'white', border: 'none', padding: '10px', borderRadius: '8px' },
  btnBorrar: { background: '#441111', color: '#ff4d4d', border: '1px solid #ff4d4d', padding: '10px', borderRadius: '8px' },
  areaPlan: { background: 'rgba(10,10,10,0.8)', padding: '8px', borderRadius: '12px', width: '100%', boxSizing: 'border-box', border: '1px solid #222' },
  headerNormal: { display: 'flex', padding: '12px', background: 'rgba(22,22,22,0.9)', borderRadius: '8px', marginBottom: '4px' },
  headerActivo: { display: 'flex', padding: '12px', background: '#1e3a8a', borderRadius: '8px 8px 0 0' },
  infoCuerpo: { display: 'flex', alignItems: 'center', gap: '10px', flex: 1 },
  manubrio: { fontSize: '1.2rem', color: '#444' },
  tag: { background: '#4da6ff', color: '#000', padding: '2px 6px', borderRadius: '4px', fontSize: '0.65rem', fontWeight: 'bold' },
  miniSelect: { background: '#222', color: '#fff', border: '1px solid #444', fontSize: '0.7rem', padding: '5px', borderRadius: '6px' },
  btnX: { background: 'none', border: 'none', color: '#ff4d4d', fontSize: '1.5rem', padding: '0 5px' },
  contenido: { padding: '15px', background: '#050505', border: '1px solid #1e3a8a', borderRadius: '0 0 8px 8px' },
  controlesLetra: { display: 'flex', justifyContent: 'space-between', marginBottom: '15px' },
  grupoControl: { display: 'flex', alignItems: 'center', gap: '8px', background: '#111', padding: '8px', borderRadius: '10px' },
  btnT: { background: '#222', border: '1px solid #333', color: '#4da6ff', padding: '8px 14px', borderRadius: '8px' },
  letraPre: { whiteSpace: 'pre-wrap', color: '#ddd', fontFamily: 'monospace', lineHeight: '1.6' },
  divisor: { margin: '25px 0 15px', color: '#4da6ff', textAlign: 'center', fontWeight: 'bold', fontSize: '0.85rem' },
  search: { width: '100%', padding: '15px', background: 'rgba(17,17,17,0.9)', border: '1px solid #333', color: '#fff', borderRadius: '12px', marginBottom: '10px', boxSizing: 'border-box', fontSize: '1rem' },
  tabs: { display: 'flex', gap: '10px', marginBottom: '15px' },
  tabActiva: { flex: 1, padding: '12px', background: '#4da6ff', color: '#000', fontWeight: 'bold', border: 'none', borderRadius: '12px' },
  tabInactiva: { flex: 1, padding: '12px', background: 'rgba(17,17,17,0.8)', color: '#666', border: '1px solid #333', borderRadius: '12px' },
  itemRepo: { display: 'flex', justifyContent: 'space-between', padding: '15px', background: 'rgba(17,17,17,0.9)', borderRadius: '12px', marginBottom: '10px', border: '1px solid #222' },
  btnP: { background: '#3b82f6', border: 'none', color: '#fff', width: '40px', height: '40px', borderRadius: '50%', fontSize: '1.6rem', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  btnEnsayoAccion: { width: '100%', padding: '15px', background: '#3b82f6', border: 'none', borderRadius: '10px', color: '#fff', fontWeight: 'bold', marginBottom: '10px' },
  cajaTextoBiblia: { padding: '20px', background: 'rgba(17,17,17,0.9)', borderRadius: '15px', marginTop: '15px', lineHeight: '1.7', color: '#eee', fontSize: '1.1rem', border: '1px solid #333', textAlign: 'center' }
}