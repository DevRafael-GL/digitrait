// Compila e liga os programas que rodam na placa de vídeo.
export function link(gl: WebGL2RenderingContext, vertex: string, pixel: string) {
  const next = gl.createProgram()!;
  gl.attachShader(next, compile(gl, gl.VERTEX_SHADER, vertex));
  gl.attachShader(next, compile(gl, gl.FRAGMENT_SHADER, pixel));
  gl.linkProgram(next);
  if (!gl.getProgramParameter(next, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(next)!);
  return next;
}

function compile(gl: WebGL2RenderingContext, type: number, code: string) {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, code);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader)!);
  return shader;
}
