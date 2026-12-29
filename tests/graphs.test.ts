import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { GRAPHS, type GraphNodes, graphVersion, inputField, nodeId } from '@/server/graphs';

/** Що застосунок вписує в кожен граф. Якщо вузол перейменують у редакторі, тест це помітить. */
const INPUTS = {
  cutout: ['image'],
  scene: ['image', 'prompt', 'seed', 'width', 'height', 'margin'],
  clip: ['image', 'prompt', 'seed', 'width', 'height'],
};

const graphs = Object.entries(GRAPHS) as [keyof typeof GRAPHS, GraphNodes][];

/** Файли моделей, які граф просить у сервера. */
const modelsOf = (nodes: GraphNodes) =>
  Object.values(nodes).flatMap(({ inputs }) =>
    Object.values(inputs).filter(
      (value): value is string => typeof value === 'string' && value.endsWith('.safetensors'),
    ),
  );

describe.each(graphs)('граф %s', (name, nodes) => {
  it('має рівно по одному вузлу для кожного входу й результату', () => {
    for (const title of INPUTS[name]) {
      const id = nodeId(nodes, title);
      expect(nodes[id]?.inputs).toHaveProperty(inputField(nodes, id));
    }
    expect(nodes[nodeId(nodes, 'result')]?.class_type).toMatch(/^Save(Image|Video)$/);
  });

  it('складається з вузлів, які зʼєднані між собою', () => {
    const linked = new Set<string>();
    for (const { inputs } of Object.values(nodes)) {
      for (const value of Object.values(inputs)) {
        if (!Array.isArray(value)) continue;
        expect(nodes).toHaveProperty(String(value[0]));
        linked.add(String(value[0]));
      }
    }
    const loose = Object.keys(nodes).filter((id) => !linked.has(id));
    expect(loose).toEqual([nodeId(nodes, 'result')]);
  });

  it('має версію, яка залежить від вмісту', () => {
    expect(graphVersion(name)).toMatch(new RegExp(`^${name}:[0-9a-f]{8}$`));
  });
});

it('кожну модель описано в graphs/README.md і завантажено в її теку', async () => {
  const readme = await readFile('graphs/README.md', 'utf8');
  const listOf = (row: RegExp, [folder, file]: [number, number]) =>
    [...readme.matchAll(row)].map((match) => `${match[folder]}/${match[file]}`).sort();
  const described = listOf(/^\| `(\S+\.safetensors)` +\| `(\w+)`/gm, [2, 1]);
  const downloaded = listOf(/^(\w+) \S+\/(\S+\.safetensors)$/gm, [1, 2]);
  expect(downloaded).toEqual(described);

  const files = described.map((place) => place.split('/')[1]).sort();
  const used = new Set(graphs.flatMap(([, nodes]) => modelsOf(nodes)));
  expect(files).toEqual([...used].sort());
});

it('вузол із назвою, якої немає або яка повторюється, помітно одразу', () => {
  const nodes = GRAPHS.cutout as GraphNodes;
  expect(() => nodeId(nodes, 'prompt')).toThrow('їх 0');
  const twice = { ...nodes, 99: structuredClone(nodes[nodeId(nodes, 'image')]) } as GraphNodes;
  expect(() => nodeId(twice, 'image')).toThrow('їх 2');
});
