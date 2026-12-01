import { CliError } from "../errors/CliError";
import type { AttributeLookup } from "../model/AttributeLookup";
import { Circle } from "../model/Circle";
import { Ellipse } from "../model/Ellipse";
import { Group } from "../model/Group";
import { Line } from "../model/Line";
import { parseNumber, parsePositiveNumber } from "../model/NumberCodec";
import { Rect } from "../model/Rect";
import type { Shape } from "../model/Shape";
import { TextShape } from "../model/TextShape";
import type { ShapeProvider } from "../plugin/extensions";

function assertParamCount(
  typeName: string,
  params: readonly string[],
  min: number,
  max: number,
): void {
  if (params.length < min || params.length > max) {
    throw new CliError(
      `invalid parameters for create ${typeName} (expected ${min === max ? min : `${min} or ${max}`} parameters, got ${params.length})`,
    );
  }
}

function applyOptionalFill(shape: Shape, fill: string | undefined): void {
  if (fill !== undefined) {
    shape.setAttribute("fill", fill);
  }
}

export class RectShapeProvider implements ShapeProvider {
  public readonly type = "rect";
  public createFromTokens(id: string, params: readonly string[]): Shape {
    assertParamCount("rect", params, 4, 5);
    const shape = new Rect(
      id,
      parseNumber(params[0], "x"),
      parseNumber(params[1], "y"),
      parsePositiveNumber(params[2], "width"),
      parsePositiveNumber(params[3], "height"),
    );
    applyOptionalFill(shape, params[4]);
    return shape;
  }
  public createFromSvg(id: string, attributes: AttributeLookup): Shape {
    return Rect.createFromSvg(id, attributes);
  }
}

export class CircleShapeProvider implements ShapeProvider {
  public readonly type = "circle";
  public createFromTokens(id: string, params: readonly string[]): Shape {
    assertParamCount("circle", params, 3, 4);
    const shape = new Circle(
      id,
      parseNumber(params[0], "cx"),
      parseNumber(params[1], "cy"),
      parsePositiveNumber(params[2], "r"),
    );
    applyOptionalFill(shape, params[3]);
    return shape;
  }
  public createFromSvg(id: string, attributes: AttributeLookup): Shape {
    return Circle.createFromSvg(id, attributes);
  }
}

export class EllipseShapeProvider implements ShapeProvider {
  public readonly type = "ellipse";
  public createFromTokens(id: string, params: readonly string[]): Shape {
    assertParamCount("ellipse", params, 4, 5);
    const shape = new Ellipse(
      id,
      parseNumber(params[0], "cx"),
      parseNumber(params[1], "cy"),
      parsePositiveNumber(params[2], "rx"),
      parsePositiveNumber(params[3], "ry"),
    );
    applyOptionalFill(shape, params[4]);
    return shape;
  }
  public createFromSvg(id: string, attributes: AttributeLookup): Shape {
    return Ellipse.createFromSvg(id, attributes);
  }
}

export class LineShapeProvider implements ShapeProvider {
  public readonly type = "line";
  public createFromTokens(id: string, params: readonly string[]): Shape {
    assertParamCount("line", params, 4, 5);
    const shape = new Line(
      id,
      parseNumber(params[0], "x1"),
      parseNumber(params[1], "y1"),
      parseNumber(params[2], "x2"),
      parseNumber(params[3], "y2"),
    );
    const stroke = params[4];
    if (stroke !== undefined) {
      shape.setAttribute("stroke", stroke);
    }
    return shape;
  }
  public createFromSvg(id: string, attributes: AttributeLookup): Shape {
    return Line.createFromSvg(id, attributes);
  }
}

export class TextShapeProvider implements ShapeProvider {
  public readonly type = "text";
  public createFromTokens(id: string, params: readonly string[]): Shape {
    assertParamCount("text", params, 3, 3);
    return new TextShape(
      id,
      parseNumber(params[0], "x"),
      parseNumber(params[1], "y"),
      params[2],
    );
  }
  public createFromSvg(
    id: string,
    attributes: AttributeLookup,
    content: string,
  ): Shape {
    return TextShape.createFromSvg(id, attributes, content);
  }
}

export class GroupShapeProvider implements ShapeProvider {
  public readonly type = "g";
  public createFromTokens(id: string, params: readonly string[]): Shape {
    assertParamCount("g", params, 0, 0);
    return new Group(id);
  }
  public createFromSvg(id: string, attributes: AttributeLookup): Shape {
    return Group.createFromSvg(id, attributes);
  }
}

export function createBuiltinShapeProviders(): ShapeProvider[] {
  return [
    new RectShapeProvider(),
    new CircleShapeProvider(),
    new EllipseShapeProvider(),
    new LineShapeProvider(),
    new TextShapeProvider(),
    new GroupShapeProvider(),
  ];
}
