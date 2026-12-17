// Sprites originais em pixel art (16x16), desenhados como SVG.
// Cada letra é uma cor; '.' é transparente.

const PALETA: Record<string, string> = {
  k: '#111111', s: '#F2C9A0', h: '#5B3A1E', a: '#3B6FD8', b: '#FFD400',
  w: '#FFFFFF', r: '#D83B3B', g: '#3FAE5A', p: '#7B4FD8', c: '#9AA3AD', e: '#FF8FA3',
  // tema alienígena
  v: '#39FF8F', d: '#1FBF68', y: '#9FEFFF', l: '#FF4FD8', m: '#5B6B78', n: '#39FF8F44',
}

const SPRITES: Record<string, string[]> = {
  guerreiro: [
    '.....kkkkkk.....',
    '....kcccccck....',
    '...kccbbbbcck...',
    '...kcckkkkcck...',
    '...kcksskssck...',
    '...kkssssssk..k.',
    '....ksseessk.kck',
    '....kkssssk.kck.',
    '...kaakkkkaakck.',
    '..kaabaaaabaack.',
    '..ksaabbbbaakk..',
    '..kskaaaaaak....',
    '...k.kaakaak....',
    '.....kaakaak....',
    '.....kkk.kkk....',
    '................',
  ],
  mago: [
    '.......kk.......',
    '......kppk......',
    '.....kpbppk.....',
    '....kppppppk....',
    '...kppppppppk...',
    '..kkkkkkkkkkkk..',
    '....ksskssk.....',
    '....kssssssk.k..',
    '....kseesssk.kbk',
    '.....kkkkkk..kk.',
    '....kppbbppk.k..',
    '...kpppbbppppk..',
    '...kskppppppk...',
    '....kppppppk....',
    '....kkk..kkk....',
    '................',
  ],
  explorador: [
    '................',
    '.....kkkkkk.....',
    '....kggggggk....',
    '...kggbbggggkk..',
    '...kkkkkkkkkk...',
    '....khsskssk....',
    '....kssssssk....',
    '....ksseessk....',
    '.....kkkkkk.....',
    '...kkgggggghk...',
    '..khkggwwgghhk..',
    '..ksk gggggkhk..',
    '...k.kggggk.k...',
    '.....khkkhk.....',
    '.....kkk.kkk....',
    '................',
  ],
  // Tema alienígena (desenhos originais): alienzinho verde e alien no disco voador
  alienzinho: [
    '...kk......kk...',
    '...kvk....kvk...',
    '....kk....kk....',
    '.....kkkkkk.....',
    '...kkvvvvvvkk...',
    '..kvvvvvvvvvvk..',
    '.kvvvvvvvvvvvvk.',
    '.kvkkkvvvvkkkvk.',
    '.kkwkkkvvkkkwkk.',
    '.kvkkkkvvkkkkvk.',
    '..kvkkvvvvkkvk..',
    '...kvvvddvvvk...',
    '....kkvvvvkk....',
    '...kvkppppkvk...',
    '....kppbbppk....',
    '....kkk..kkk....',
  ],
  disco: [
    '................',
    '......kkkk......',
    '.....kyyyyk.....',
    '....kyvvvvyk....',
    '....kvkvvkvk....',
    '...kyvvddvvyk...',
    '.kkkkkkkkkkkkkk.',
    'kccmccccccccmcck',
    'kclcccbcclcccbck',
    '.kkmmmmmmmmmmkk.',
    '...kkkkkkkkkk...',
    '.....nnnnnn.....',
    '....nnnnnnnn....',
    '...nnnnnnnnnn...',
    '..nnnnnnnnnnnn..',
    '................',
  ],
}

// Classes novas usam os desenhos existentes (o Hiperfocado é o mago de capa vermelha).
SPRITES.sentinela = SPRITES.guerreiro
SPRITES.arquiteto = SPRITES.mago
SPRITES.caos = SPRITES.explorador
SPRITES.hiperfocado = SPRITES.mago.map((l) => l.replace(/p/g, 'r'))

export function Sprite({ classe, tamanho = 96, pulando = false }: { classe: string; tamanho?: number; pulando?: boolean }) {
  const linhas = SPRITES[classe] ?? SPRITES.explorador
  const rects: JSX.Element[] = []
  linhas.forEach((linha, y) =>
    [...linha].forEach((ch, x) => {
      const cor = PALETA[ch]
      if (cor) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={cor} />)
    }),
  )
  return (
    <svg
      className={pulando ? 'sprite pulando' : 'sprite'}
      viewBox="0 0 16 16"
      width={tamanho}
      height={tamanho}
      shapeRendering="crispEdges"
      aria-hidden
    >
      {rects}
    </svg>
  )
}
