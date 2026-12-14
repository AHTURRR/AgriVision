<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\EducationModule;
use Illuminate\Http\Request;

class EducationController extends Controller
{
    public function index(Request $request)
    {
        $query = EducationModule::where('status', 'published')
            ->orderBy('published_at', 'desc');

        if ($request->filled('q')) {
            $term = mb_strtolower((string) $request->query('q'));
            $query->where(function ($sub) use ($term) {
                $sub->whereRaw('LOWER(title) LIKE ?', ["%{$term}%"])
                    ->orWhereRaw('LOWER(summary) LIKE ?', ["%{$term}%"]);
            });
        }

        $modules = $query->get();

        return response()->json([
            'success' => true,
            'data' => $modules
        ]);
    }

    public function show(Request $request, EducationModule $module)
    {
        if ($module->status !== 'published') {
            return response()->json(['success' => false, 'message' => 'Not found'], 404);
        }

        return response()->json([
            'success' => true,
            'data' => $module
        ]);
    }
}
