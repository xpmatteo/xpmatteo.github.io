import { IMAGES } from "./load_all_images.js";
import { Point } from "../lib/hexlib.js";


export class GraphicalContext {
    constructor(ctx) {
        this.ctx = ctx;
    }

    drawEllipse(pixel, width, height, color) {
        this.ctx.save();
        this.ctx.fillStyle = color;
        this.ctx.beginPath();
        this.ctx.ellipse(pixel.x, pixel.y, width, height, 0, 0, 2 * Math.PI);
        this.ctx.fill();
        this.ctx.closePath();
        this.ctx.restore();
    }

    drawCircle(pixel, radius=5, color='red') {
        this.ctx.save();
        this.ctx.beginPath();
        this.ctx.arc(pixel.x, pixel.y, radius, 0, Math.PI * 2, false);
        this.ctx.fillStyle = color;
        this.ctx.fill();
        this.ctx.closePath();
        this.ctx.restore();
    }

    drawLine(pixelFrom, pixelTo, lineWidth, color) {
        this.ctx.save();
        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = lineWidth;
        this.ctx.beginPath();
        this.ctx.moveTo(pixelFrom.x, pixelFrom.y);
        this.ctx.lineTo(pixelTo.x, pixelTo.y);
        this.ctx.stroke();
        this.ctx.closePath();
        this.ctx.restore();
    }

    /**
     * A smooth curve from the first point to the last, pulled towards the middle one
     * @param {Point[]} points three of them
     */
    drawCurve([from, control, to], lineWidth, color) {
        this.ctx.save();
        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = lineWidth;
        this.ctx.beginPath();
        this.ctx.moveTo(from.x, from.y);
        this.ctx.quadraticCurveTo(control.x, control.y, to.x, to.y);
        this.ctx.stroke();
        this.ctx.restore();
    }

    hilightHex(size, pixelCoordinate) {
        let x = size.x-10;
        let y = size.y-2;
        this.ctx.save();
        this.ctx.globalAlpha = 0.5;
        this.ctx.fillStyle = 'lightgreen';
        this.ctx.beginPath();
        this.ctx.moveTo(pixelCoordinate.x, pixelCoordinate.y);
        this.ctx.lineTo(pixelCoordinate.x, pixelCoordinate.y - y);
        this.ctx.lineTo(pixelCoordinate.x + x, pixelCoordinate.y - y / 2);
        this.ctx.lineTo(pixelCoordinate.x + x, pixelCoordinate.y + y / 2);
        this.ctx.lineTo(pixelCoordinate.x, pixelCoordinate.y + y);
        this.ctx.lineTo(pixelCoordinate.x - x, pixelCoordinate.y + y / 2);
        this.ctx.lineTo(pixelCoordinate.x - x, pixelCoordinate.y - y / 2);
        this.ctx.lineTo(pixelCoordinate.x, pixelCoordinate.y - y);
        this.ctx.fill();
        this.ctx.closePath();
        this.ctx.restore();
    }

    writeText(text, pixelCoordinate, font="12pt Arial", color='black') {
        this.ctx.save();
        this.ctx.font = font;
        this.ctx.fillStyle = color;
        this.ctx.fillText(text, pixelCoordinate.x, pixelCoordinate.y);
        this.ctx.restore();
    }

    /** Like writeText, but the text is centered horizontally on the point */
    writeCenteredText(text, pixelCoordinate, font="12pt Arial", color='black') {
        this.ctx.save();
        this.ctx.textAlign = 'center';
        this.writeText(text, pixelCoordinate, font, color);
        this.ctx.restore();
    }

    /** A white disc with a thin dark border, with the text centered in it */
    writeTextInCircle(text, center, radius, font) {
        this.ctx.save();
        this.ctx.beginPath();
        this.ctx.arc(center.x, center.y, radius, 0, Math.PI * 2, false);
        this.ctx.fillStyle = 'white';
        this.ctx.fill();
        this.ctx.lineWidth = 1.5;
        this.ctx.strokeStyle = '#333333';
        this.ctx.stroke();
        this.ctx.font = font;
        this.ctx.fillStyle = 'black';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText(text, center.x, center.y + 1);
        this.ctx.restore();
    }

    drawImage(url, pixelCoordinate) {
        let img = IMAGES[url];
        if (!img) {
            throw new Error(`Image ${url} not found`);
        }
        this.ctx.drawImage(img, pixelCoordinate.x, pixelCoordinate.y, img.width, img.height);
        return new Point(img.width, img.height);
    }

    drawImageCentered(url, pixelCoordinate, scale = 1) {
        let img = IMAGES[url];
        if (!img) {
            throw new Error(`Image ${url} not found`);
        }
        const width = img.width * scale;
        const height = img.height * scale;
        this.ctx.drawImage(img, pixelCoordinate.x - width / 2, pixelCoordinate.y - height / 2, width, height);
        return new Point(width, height);
    }

    drawRect(pixelCoordinate, width, height, lineWidth, color) {
        this.ctx.save();
        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = lineWidth;
        this.ctx.strokeRect(pixelCoordinate.x, pixelCoordinate.y, width, height);
        this.ctx.restore();
    }

    drawCross(pixelCoordinate, lineWidth, color) {
        this.ctx.save();
        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = lineWidth;
        this.ctx.beginPath();
        const length = 20;
        this.ctx.moveTo(pixelCoordinate.x - length, pixelCoordinate.y - length);
        this.ctx.lineTo(pixelCoordinate.x + length, pixelCoordinate.y + length);
        this.ctx.moveTo(pixelCoordinate.x + length, pixelCoordinate.y - length);
        this.ctx.lineTo(pixelCoordinate.x - length, pixelCoordinate.y + length);
        this.ctx.stroke();
        this.ctx.closePath();
        this.ctx.restore();
    }

}
